-- ============================================================================
-- 000007 — Domaines verticaux manquants
-- tracking · analytics · matching · scheduling · search · settings · disputes
-- RLS stricte, RPC SECURITY DEFINER (search_path verrouillé), audit et realtime.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TRACKING : positions temps réel d'une mission
-- ----------------------------------------------------------------------------
create table if not exists public.mission_positions (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  accuracy double precision,
  recorded_at timestamptz not null default now(),
  unique (mission_id, provider_id, recorded_at)
);

create index if not exists idx_mission_positions_mission on public.mission_positions(mission_id, recorded_at desc);

alter table public.mission_positions enable row level security;

-- Lecture : participants de la mission + admin
drop policy if exists mission_positions_participant_select on public.mission_positions;
create policy mission_positions_participant_select on public.mission_positions
  for select to authenticated
  using (public.mission_participant(mission_id) or public.is_admin());

-- Le prestataire publie sa position via RPC uniquement (pas d'insert direct)
drop policy if exists mission_positions_no_insert on public.mission_positions;
create policy mission_positions_no_insert on public.mission_positions
  for insert to authenticated
  with check (false);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'mission_positions'
  ) then
    alter publication supabase_realtime add table public.mission_positions;
  end if;
end
$$;

-- Publier une position : le prestataire de la mission, mission en cours uniquement
create or replace function public.update_mission_position(
  p_mission_id uuid,
  p_latitude double precision,
  p_longitude double precision,
  p_accuracy double precision default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_position_id uuid;
begin
  if p_latitude is null or p_latitude < -90 or p_latitude > 90
     or p_longitude is null or p_longitude < -180 or p_longitude > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;
  if not exists(
    select 1 from public.missions m
    where m.id = p_mission_id
      and m.provider_id = auth.uid()
      and m.status in ('assigned', 'in_progress')
  ) then
    raise exception 'NOT_MISSION_PROVIDER';
  end if;
  insert into public.mission_positions(mission_id, provider_id, latitude, longitude, accuracy)
  values (p_mission_id, auth.uid(), p_latitude, p_longitude, p_accuracy)
  returning id into v_position_id;
  return v_position_id;
end;
$$;

revoke all on function public.update_mission_position(uuid, double precision, double precision, double precision)
  from public;
grant execute on function public.update_mission_position(uuid, double precision, double precision, double precision)
  to authenticated;

-- Dernière position d'une mission (participant uniquement)
create or replace function public.get_mission_position(p_mission_id uuid)
returns table (
  latitude double precision,
  longitude double precision,
  accuracy double precision,
  recorded_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select mp.latitude, mp.longitude, mp.accuracy, mp.recorded_at
  from public.mission_positions mp
  where mp.mission_id = p_mission_id
    and public.mission_participant(p_mission_id)
  order by mp.recorded_at desc
  limit 1;
$$;

revoke all on function public.get_mission_position(uuid) from public;
grant execute on function public.get_mission_position(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. ANALYTICS : statistiques du prestataire connecté
-- ----------------------------------------------------------------------------
create or replace function public.provider_stats()
returns table (
  total_missions bigint,
  completed_missions bigint,
  cancelled_missions bigint,
  active_missions bigint,
  total_revenue numeric,
  rating numeric,
  completed_jobs bigint,
  response_rate numeric,
  last_7d_missions bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(m.id)::bigint,
    count(m.id) filter (where m.status = 'completed')::bigint,
    count(m.id) filter (where m.status = 'cancelled')::bigint,
    count(m.id) filter (where m.status in ('assigned', 'in_progress'))::bigint,
    coalesce(sum(case when m.status = 'completed' then r.quoted_amount else 0 end), 0),
    coalesce((select pp.rating from public.provider_profiles pp where pp.id = auth.uid()), 0),
    (select pp.completed_jobs from public.provider_profiles pp where pp.id = auth.uid()),
    case when count(m.id) = 0 then 0
         else round(100.0 * count(m.id) filter (where m.status = 'completed') / count(m.id), 1)
    end,
    count(m.id) filter (where m.created_at >= now() - interval '7 days')::bigint
  from public.missions m
  join public.service_requests r on r.id = m.request_id
  where m.provider_id = auth.uid()
  group by auth.uid();
$$;

revoke all on function public.provider_stats() from public;
grant execute on function public.provider_stats() to authenticated;

-- ----------------------------------------------------------------------------
-- 3. MATCHING : prestataires pertinents pour une demande ouverte
-- (vérifiés, disponibles, notés ; la proximité géographique précise reste
--  gérée à terme par les coordonnées — ici tri par note puis missions)
-- ----------------------------------------------------------------------------
create or replace function public.match_providers(p_request_id uuid)
returns table (
  provider_id uuid,
  full_name text,
  phone text,
  rating numeric,
  completed_jobs integer,
  vehicle_type text,
  service_radius_km numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    pp.id,
    pr.full_name,
    pr.phone,
    pp.rating,
    pp.completed_jobs,
    pp.vehicle_type,
    pp.service_radius_km
  from public.service_requests r
  join public.provider_profiles pp
    on pp.status = 'verified' and pp.available = true
  join public.profiles pr on pr.id = pp.id
  where r.id = p_request_id
    and (r.customer_id = auth.uid()
         or exists(select 1 from public.missions m where m.request_id = r.id and m.provider_id = auth.uid())
         or public.is_admin())
    and not exists(select 1 from public.missions m where m.request_id = r.id)
  order by pp.rating desc, pp.completed_jobs desc
  limit 12;
$$;

revoke all on function public.match_providers(uuid) from public;
grant execute on function public.match_providers(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 4. SCHEDULING : créneaux de disponibilité du prestataire
-- ----------------------------------------------------------------------------
create table if not exists public.provider_slots (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6), -- 0 = dimanche
  start_minute smallint not null check (start_minute between 0 and 1439),
  end_minute smallint not null check (end_minute between 0 and 1440),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (end_minute > start_minute)
);

create index if not exists idx_provider_slots_provider on public.provider_slots(provider_id, active);

alter table public.provider_slots enable row level security;

drop policy if exists provider_slots_owner_select on public.provider_slots;
create policy provider_slots_owner_select on public.provider_slots
  for select to authenticated
  using (provider_id = auth.uid() or public.is_admin());

drop policy if exists provider_slots_owner_write on public.provider_slots;
create policy provider_slots_owner_write on public.provider_slots
  for all to authenticated
  using (provider_id = auth.uid() or public.is_admin())
  with check (provider_id = auth.uid() or public.is_admin());

-- Créer/mettre à jour un créneau (propriétaire uniquement, via RPC pour validation)
create or replace function public.upsert_provider_slot(
  p_slot_id uuid default null,
  p_day smallint default 0,
  p_start_minute smallint default 540,
  p_end_minute smallint default 1080,
  p_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_provider() then raise exception 'NOT_PROVIDER'; end if;
  if p_day < 0 or p_day > 6 then raise exception 'INVALID_DAY'; end if;
  if p_start_minute < 0 or p_start_minute >= 1440 then raise exception 'INVALID_START'; end if;
  if p_end_minute <= p_start_minute or p_end_minute > 1440 then raise exception 'INVALID_END'; end if;

  if p_slot_id is not null and not exists(
    select 1 from public.provider_slots where id = p_slot_id and provider_id = auth.uid()
  ) then
    raise exception 'SLOT_NOT_FOUND';
  end if;

  insert into public.provider_slots(id, provider_id, day_of_week, start_minute, end_minute, active)
  values (coalesce(p_slot_id, gen_random_uuid()), auth.uid(), p_day, p_start_minute, p_end_minute, p_active)
  on conflict (id) do update set
    day_of_week = excluded.day_of_week,
    start_minute = excluded.start_minute,
    end_minute = excluded.end_minute,
    active = excluded.active
  returning id into v_id;

  perform public.audit_log('provider_slot_upsert', 'provider_slots', v_id,
    jsonb_build_object('day', p_day, 'start', p_start_minute, 'end', p_end_minute));
  return v_id;
end;
$$;

revoke all on function public.upsert_provider_slot(uuid, smallint, smallint, smallint, boolean) from public;
grant execute on function public.upsert_provider_slot(uuid, smallint, smallint, smallint, boolean) to authenticated;

-- Supprimer un créneau (propriétaire uniquement)
create or replace function public.delete_provider_slot(p_slot_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists(
    select 1 from public.provider_slots where id = p_slot_id and provider_id = auth.uid()
  ) then
    raise exception 'SLOT_NOT_FOUND';
  end if;
  delete from public.provider_slots where id = p_slot_id;
  perform public.audit_log('provider_slot_delete', 'provider_slots', p_slot_id);
end;
$$;

revoke all on function public.delete_provider_slot(uuid) from public;
grant execute on function public.delete_provider_slot(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. SEARCH : recherche catalogue (services, catégories) et prestataires
-- ----------------------------------------------------------------------------
drop function if exists public.search_catalog(text, integer);

create or replace function public.search_catalog(p_query text, p_limit integer default 20)
returns table (
  kind text,        -- 'service' | 'category' | 'provider'
  id uuid,
  slug text,
  title text,
  subtitle text
)
language sql
stable
security definer
set search_path = public
as $$
  select 'service'::text, s.id, s.slug, s.name, s.description
  from public.services s
  where s.active = true and s.name ilike '%' || p_query || '%'
  union all
  select 'category'::text, c.id, c.slug, c.name, coalesce(c.description, '')
  from public.service_categories c
  where c.active = true and c.name ilike '%' || p_query || '%'
  union all
  select 'provider'::text, pp.id, null::text, pr.full_name, coalesce(pp.vehicle_type, 'Prestataire')
  from public.provider_profiles pp
  join public.profiles pr on pr.id = pp.id
  where pp.status = 'verified' and pr.full_name ilike '%' || p_query || '%'
  order by 1
  limit greatest(1, least(p_limit, 50));
$$;

revoke all on function public.search_catalog(text, integer) from public;
grant execute on function public.search_catalog(text, integer) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. SETTINGS : préférences utilisateur
-- ----------------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  locale text not null default 'fr',
  notifications_enabled boolean not null default true,
  push_enabled boolean not null default true,
  email_notifications boolean not null default true,
  theme_mode text not null default 'system' check (theme_mode in ('light', 'dark', 'system')),
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists user_settings_owner_select on public.user_settings;
create policy user_settings_owner_select on public.user_settings
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists user_settings_owner_write on public.user_settings;
create policy user_settings_owner_write on public.user_settings
  for all to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- Mettre à jour ses préférences (upsert sûr)
create or replace function public.upsert_user_settings(
  p_locale text default 'fr',
  p_notifications_enabled boolean default true,
  p_push_enabled boolean default true,
  p_email_notifications boolean default true,
  p_theme_mode text default 'system'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_theme_mode not in ('light', 'dark', 'system') then raise exception 'INVALID_THEME'; end if;
  if length(coalesce(p_locale, '')) > 10 then raise exception 'INVALID_LOCALE'; end if;
  insert into public.user_settings(user_id, locale, notifications_enabled, push_enabled, email_notifications, theme_mode, updated_at)
  values (auth.uid(), p_locale, p_notifications_enabled, p_push_enabled, p_email_notifications, p_theme_mode, now())
  on conflict (user_id) do update set
    locale = excluded.locale,
    notifications_enabled = excluded.notifications_enabled,
    push_enabled = excluded.push_enabled,
    email_notifications = excluded.email_notifications,
    theme_mode = excluded.theme_mode,
    updated_at = now();
end;
$$;

revoke all on function public.upsert_user_settings(text, boolean, boolean, boolean, text) from public;
grant execute on function public.upsert_user_settings(text, boolean, boolean, boolean, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 7. DISPUTES : le participant peut ouvrir un litige via RPC sécurisée
-- (validation métier + anti-doublon + audit + notification)
-- ----------------------------------------------------------------------------
create or replace function public.create_dispute(
  p_request_id uuid,
  p_reason text,
  p_details text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dispute_id uuid;
  v_customer uuid;
  v_provider uuid;
  v_admin uuid;
begin
  if p_reason is null or length(trim(p_reason)) < 5 then
    raise exception 'REASON_TOO_SHORT';
  end if;

  select r.customer_id, m.provider_id into v_customer, v_provider
  from public.service_requests r
  left join public.missions m on m.request_id = r.id
  where r.id = p_request_id;

  if v_customer is null then raise exception 'REQUEST_NOT_FOUND'; end if;
  if auth.uid() <> v_customer and auth.uid() <> v_provider then
    raise exception 'NOT_PARTICIPANT';
  end if;

  -- Un seul litige actif par demande
  if exists(
    select 1 from public.disputes d
    where d.request_id = p_request_id and d.status in ('open', 'under_review')
  ) then
    raise exception 'DISPUTE_ALREADY_OPEN';
  end if;

  insert into public.disputes(request_id, raised_by, reason, details, status)
  values (p_request_id, auth.uid(), trim(p_reason), p_details, 'open')
  returning id into v_dispute_id;

  perform public.audit_log('dispute_open', 'disputes', v_dispute_id,
    jsonb_build_object('request', p_request_id, 'reason', trim(p_reason)));

  -- Notification à l'admin la plus proche : jamais de NULL (FK sur notifications)
  select id into v_admin from public.profiles where role = 'admin' order by created_at limit 1;
  if v_admin is not null then
    perform public.notify_user(
      v_admin,
      'Nouveau litige',
      'Un litige a été ouvert sur une mission.',
      'dispute',
      jsonb_build_object('dispute_id', v_dispute_id)
    );
  end if;
  return v_dispute_id;
end;
$$;

revoke all on function public.create_dispute(uuid, text, text) from public;
grant execute on function public.create_dispute(uuid, text, text) to authenticated;

-- La lecture des litiges par le client/prestataire concerné
drop policy if exists disputes_participant_select on public.disputes;
create policy disputes_participant_select on public.disputes
  for select to authenticated
  using (raised_by = auth.uid()
    or exists(select 1 from public.service_requests r
              where r.id = request_id and r.customer_id = auth.uid())
    or exists(select 1 from public.missions m
              where m.request_id = request_id and m.provider_id = auth.uid())
    or public.is_admin());
