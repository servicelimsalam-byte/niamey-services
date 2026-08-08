-- 000002_core_operations.sql
-- Durcissement du socle : modèles de mise en relation, portefeuille, versements,
-- litiges, paramètres plateforme, RPCs sécurisées (SECURITY DEFINER, search_path fixé)
-- et audit systématique des mutations sensibles.

-- ============================================================================
-- Tables manquantes
-- ============================================================================

create table public.mission_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  provider_id uuid not null references public.provider_profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','withdrawn')),
  price numeric(12,2) check (price is null or price >= 0),
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, provider_id)
);

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  balance numeric(14,2) not null default 0 check (balance >= 0),
  currency text not null default 'XOF',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotence garantie par l'unicité (reference_type, reference_id)
create table public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  type text not null check (type in ('credit','debit')),
  reference_type text not null,
  reference_id uuid,
  description text,
  created_at timestamptz not null default now(),
  unique (reference_type, reference_id)
);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.provider_profiles(id),
  amount numeric(12,2) not null check (amount > 0),
  method public.payment_method not null,
  status text not null default 'pending' check (status in ('pending','processing','paid','failed','cancelled')),
  provider_reference text,
  processed_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  raised_by uuid not null references public.profiles(id),
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open','under_review','resolved','dismissed')),
  resolution text,
  resolved_by uuid references public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_settings (
  key text primary key,
  value text not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- Index
-- ============================================================================

create index idx_offers_request on public.mission_offers(request_id, created_at desc);
create index idx_offers_provider on public.mission_offers(provider_id, status);
create index idx_payments_request on public.payments(request_id);
create index idx_payments_customer on public.payments(customer_id, created_at desc);
-- Idempotence des paiements : une seule ligne par (demande, clé d'idempotence)
create unique index payments_idempotency on public.payments(request_id, provider_reference) where provider_reference is not null;
create index idx_reviews_provider on public.reviews(provider_id, created_at desc);
create index idx_audit_created on public.audit_logs(created_at desc);
create index idx_tickets_user on public.support_tickets(user_id, updated_at desc);
create index idx_wallet_tx on public.wallet_transactions(wallet_id, created_at desc);
create index idx_disputes_request on public.disputes(request_id, status);
create index idx_payouts_provider on public.payouts(provider_id, status);
create index idx_provider_status on public.provider_profiles(status);
create index idx_requests_provider_view on public.service_requests(status, created_at desc);

-- ============================================================================
-- RLS sur les nouvelles tables
-- ============================================================================

alter table public.mission_offers enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.payouts enable row level security;
alter table public.disputes enable row level security;
alter table public.platform_settings enable row level security;

create policy offers_provider_select on public.mission_offers for select to authenticated
  using (provider_id = auth.uid());
create policy offers_customer_select on public.mission_offers for select to authenticated
  using (exists(select 1 from public.service_requests r where r.id = request_id and r.customer_id = auth.uid()));
create policy offers_admin_select on public.mission_offers for select to authenticated
  using (public.is_admin());
create policy offers_provider_insert on public.mission_offers for insert to authenticated
  with check (provider_id = auth.uid() and public.is_provider());
create policy offers_provider_update on public.mission_offers for update to authenticated
  using (provider_id = auth.uid() and status = 'pending')
  with check (provider_id = auth.uid() and status in ('pending','declined','withdrawn'));

create policy wallets_own_select on public.wallets for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy wallet_tx_own_select on public.wallet_transactions for select to authenticated
  using (exists(select 1 from public.wallets w where w.id = wallet_id and (w.user_id = auth.uid() or public.is_admin())));

create policy payouts_own_select on public.payouts for select to authenticated
  using (provider_id = auth.uid() or public.is_admin());

create policy disputes_participant_select on public.disputes for select to authenticated
  using (raised_by = auth.uid()
    or public.is_admin()
    or exists(select 1 from public.service_requests r
              where r.id = request_id
                and (r.customer_id = auth.uid()
                     or exists(select 1 from public.missions m where m.request_id = r.id and m.provider_id = auth.uid()))));
create policy disputes_participant_insert on public.disputes for insert to authenticated
  with check (raised_by = auth.uid() and status = 'open');
create policy settings_admin_all on public.platform_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- RLS : un prestataire voit les demandes ouvertes (sans mission déjà affectée)
create policy requests_provider_select on public.service_requests for select to authenticated
  using (public.is_provider()
    and status in ('submitted','quoted')
    and not exists(select 1 from public.missions m where m.request_id = id));

-- ============================================================================
-- Rafraîchissement des politiques existantes (mutations sensibles via RPC)
-- ============================================================================

drop policy if exists requests_customer_insert on public.service_requests;
create policy requests_customer_insert on public.service_requests for insert to authenticated
  with check (customer_id = auth.uid() and status = 'draft');

drop policy if exists requests_customer_update on public.service_requests;
create policy requests_customer_update on public.service_requests for update to authenticated
  using (customer_id = auth.uid() and status = 'draft')
  with check (customer_id = auth.uid() and status = 'draft');

-- provider_profiles : le prestataire gère sa propre disponibilité
create policy provider_self_update on public.provider_profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ============================================================================
-- Durcissement : colonnes sensibles non modifiables par le client (RPC uniquement)
-- ============================================================================

-- Un utilisateur ne peut pas s'auto-promouvoir (admin_set_user_role est SECURITY DEFINER)
-- NB : Supabase accorde ALL sur les nouvelles tables via ALTER DEFAULT PRIVILEGES ; une
-- révocation au niveau colonne est donc sans effet. On révoque UPDATE au niveau table puis
-- on ré-accorde uniquement les colonnes que le client est autorisé à modifier.
revoke update on public.profiles from authenticated, anon;
grant update (full_name, avatar_url, updated_at) on public.profiles to authenticated;

-- Un prestataire ne peut pas s'auto-vérifier ni modifier note/jobs
-- (admin_set_provider_status et complete_mission sont SECURITY DEFINER)
revoke update on public.provider_profiles from authenticated, anon;
grant update (available, vehicle_type, service_radius_km, updated_at) on public.provider_profiles to authenticated;

-- Les avis ne passent que par create_review (SECURITY DEFINER, participation validée)
drop policy if exists reviews_customer_insert on public.reviews;

-- Les messages : lecture pour les participants, insertion réservée aux participants de la mission
-- (aucune mise à jour/suppression directe)
drop policy if exists messages_participant on public.messages;
create policy messages_participant_select on public.messages for select to authenticated
  using (sender_id = auth.uid()
    or exists(select 1 from public.missions m
              where m.id = mission_id
                and (m.provider_id = auth.uid()
                     or exists(select 1 from public.service_requests r where r.id = m.request_id and r.customer_id = auth.uid()))));
create policy messages_participant_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid()
    and exists(select 1 from public.missions m
               where m.id = mission_id
                 and (m.provider_id = auth.uid()
                      or exists(select 1 from public.service_requests r where r.id = m.request_id and r.customer_id = auth.uid()))));

-- Les offres ne peuvent viser que des demandes ouvertes, sans mission déjà affectée
drop policy if exists offers_provider_insert on public.mission_offers;
create policy offers_provider_insert on public.mission_offers for insert to authenticated
  with check (provider_id = auth.uid()
    and public.is_provider()
    and exists(select 1 from public.service_requests r
               where r.id = request_id
                 and r.status in ('submitted','quoted')
                 and not exists(select 1 from public.missions m where m.request_id = r.id)));

-- Les litiges : uniquement pour une demande à laquelle on participe
drop policy if exists disputes_participant_insert on public.disputes;
create policy disputes_participant_insert on public.disputes for insert to authenticated
  with check (raised_by = auth.uid()
    and status = 'open'
    and exists(select 1 from public.service_requests r
               where r.id = request_id
                 and (r.customer_id = auth.uid()
                      or exists(select 1 from public.missions m where m.request_id = r.id and m.provider_id = auth.uid()))));

-- ============================================================================
-- Helpers (SECURITY DEFINER, search_path verrouillé)
-- ============================================================================

create or replace function public.audit_log(action text, entity text, entity_id uuid, metadata jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.audit_logs(actor_id, action, entity, entity_id, metadata)
  values (auth.uid(), action, entity, entity_id, metadata);
$$;

create or replace function public.notify_user(p_user_id uuid, p_title text, p_body text, p_type text default 'info', p_data jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications(user_id, title, body, type, data)
  values (p_user_id, p_title, p_body, p_type, p_data);
end;
$$;

create or replace function public.provider_verified()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.provider_profiles pp
    join public.profiles p on p.id = pp.id
    where pp.id = auth.uid() and p.role = 'provider' and pp.status = 'verified'
  );
$$;

-- Création du profil + portefeuille à l'inscription
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, phone, full_name)
  values (new.id, new.phone, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  insert into public.wallets(user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ============================================================================
-- RPCs client : demandes
-- ============================================================================

create or replace function public.submit_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_request public.service_requests%rowtype;
begin
  select * into v_request from public.service_requests where id = p_request_id for update;
  if v_request.id is null then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_request.customer_id <> auth.uid() then raise exception 'NOT_OWNER'; end if;
  if v_request.status <> 'draft' then raise exception 'INVALID_STATUS'; end if;
  if v_request.pickup_address is null or length(trim(v_request.pickup_address)) = 0 then
    raise exception 'PICKUP_REQUIRED';
  end if;
  update public.service_requests set status = 'submitted', updated_at = now() where id = p_request_id;
  perform public.audit_log('request_submit', 'service_requests', p_request_id);
  return p_request_id;
end;
$$;

create or replace function public.cancel_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_request public.service_requests%rowtype;
begin
  select * into v_request from public.service_requests where id = p_request_id for update;
  if v_request.id is null then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_request.customer_id <> auth.uid() then raise exception 'NOT_OWNER'; end if;
  if v_request.status not in ('submitted','quoted','accepted') then raise exception 'INVALID_STATUS'; end if;
  update public.service_requests set status = 'cancelled', updated_at = now() where id = p_request_id;
  perform public.audit_log('request_cancel', 'service_requests', p_request_id);
  return p_request_id;
end;
$$;

-- ============================================================================
-- RPCs : mise en relation
-- ============================================================================

-- Le client accepte une offre : création de la mission (unique par demande)
create or replace function public.accept_offer(p_offer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_offer public.mission_offers%rowtype;
  v_request public.service_requests%rowtype;
  v_mission_id uuid;
begin
  select * into v_offer from public.mission_offers where id = p_offer_id for update;
  if v_offer.id is null then raise exception 'OFFER_NOT_FOUND'; end if;
  if v_offer.status <> 'pending' then raise exception 'OFFER_NOT_AVAILABLE'; end if;

  select * into v_request from public.service_requests where id = v_offer.request_id for update;
  if v_request.customer_id <> auth.uid() then raise exception 'NOT_OWNER'; end if;
  if v_request.status not in ('submitted','quoted') then raise exception 'INVALID_STATUS'; end if;
  if exists(select 1 from public.missions m where m.request_id = v_request.id) then
    raise exception 'ALREADY_ASSIGNED';
  end if;

  insert into public.missions(request_id, provider_id, status)
  values (v_request.id, v_offer.provider_id, 'assigned')
  on conflict (request_id) do nothing
  returning id into v_mission_id;

  -- Course entre deux acceptations : l'unicité missions.request_id protège l'intégrité
  if v_mission_id is null then raise exception 'ALREADY_ASSIGNED'; end if;

  update public.mission_offers set status = 'accepted', updated_at = now() where id = p_offer_id;
  update public.mission_offers set status = 'declined', updated_at = now()
    where request_id = v_request.id and id <> p_offer_id and status = 'pending';
  update public.service_requests set status = 'accepted', updated_at = now() where id = v_request.id;

  perform public.audit_log('offer_accept', 'missions', v_mission_id, jsonb_build_object('offer_id', p_offer_id));
  perform public.notify_user(v_offer.provider_id, 'Mission confirmée',
    'Une mission vous a été confiée. Consultez vos missions pour démarrer.', 'mission', jsonb_build_object('mission_id', v_mission_id));
  return v_mission_id;
end;
$$;

-- Le prestataire démarre la mission
create or replace function public.start_mission(p_mission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_mission public.missions%rowtype;
begin
  select * into v_mission from public.missions where id = p_mission_id for update;
  if v_mission.id is null then raise exception 'MISSION_NOT_FOUND'; end if;
  if v_mission.provider_id <> auth.uid() then raise exception 'NOT_ASSIGNED'; end if;
  if not public.provider_verified() then raise exception 'PROVIDER_NOT_VERIFIED'; end if;
  if v_mission.status <> 'assigned' then raise exception 'INVALID_STATUS'; end if;
  update public.missions set status = 'in_progress', started_at = now(), updated_at = now() where id = p_mission_id;
  perform public.audit_log('mission_start', 'missions', p_mission_id);
  perform public.notify_user(
    (select r.customer_id from public.service_requests r where r.id = v_mission.request_id),
    'Mission en cours', 'Votre prestataire a démarré la mission.', 'mission',
    jsonb_build_object('mission_id', p_mission_id));
  return p_mission_id;
end;
$$;

-- Le prestataire termine la mission : crédit du portefeuille (85 % après commission plateforme 15 %)
create or replace function public.complete_mission(p_mission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mission public.missions%rowtype;
  v_request public.service_requests%rowtype;
  v_service public.services%rowtype;
  v_gross numeric(12,2);
  v_wallet uuid;
begin
  select * into v_mission from public.missions where id = p_mission_id for update;
  if v_mission.id is null then raise exception 'MISSION_NOT_FOUND'; end if;
  if v_mission.provider_id <> auth.uid() then raise exception 'NOT_ASSIGNED'; end if;
  if v_mission.status <> 'in_progress' then raise exception 'INVALID_STATUS'; end if;
  if exists(select 1 from public.wallet_transactions where reference_type = 'mission_payout' and reference_id = p_mission_id) then
    raise exception 'ALREADY_COMPLETED';
  end if;

  select * into v_request from public.service_requests where id = v_mission.request_id;
  select * into v_service from public.services where id = v_request.service_id;
  v_gross := coalesce(v_request.quoted_amount, v_service.base_price, 0);

  update public.missions set status = 'completed', completed_at = now(), updated_at = now() where id = p_mission_id;
  update public.service_requests set status = 'completed', updated_at = now() where id = v_request.id;
  update public.provider_profiles set completed_jobs = completed_jobs + 1, updated_at = now() where id = v_mission.provider_id;

  select id into v_wallet from public.wallets where user_id = v_mission.provider_id;
  if v_wallet is not null then
    insert into public.wallet_transactions(wallet_id, amount, type, reference_type, reference_id, description)
    values (v_wallet, round(v_gross * 0.85, 2), 'credit', 'mission_payout', p_mission_id,
            'Paiement mission (commission 15 % déduite)');
    update public.wallets set balance = balance + round(v_gross * 0.85, 2), updated_at = now() where id = v_wallet;
  end if;

  perform public.audit_log('mission_complete', 'missions', p_mission_id, jsonb_build_object('gross', v_gross));
  perform public.notify_user(
    (select r.customer_id from public.service_requests r where r.id = v_mission.request_id),
    'Mission terminée', 'Votre prestataire a terminé la mission. Pensez à le noter.', 'mission',
    jsonb_build_object('mission_id', p_mission_id));
  return p_mission_id;
end;
$$;

-- L'ancien accept_mission est remplacé par le flux basé sur les offres
drop function if exists public.accept_mission(uuid);

-- Le client annule une mission affectée (avant ou pendant le déroulé)
create or replace function public.cancel_mission(p_mission_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mission public.missions%rowtype;
  v_customer uuid;
begin
  select * into v_mission from public.missions where id = p_mission_id for update;
  if v_mission.id is null then raise exception 'MISSION_NOT_FOUND'; end if;
  select customer_id into v_customer from public.service_requests where id = v_mission.request_id;
  if v_customer <> auth.uid() then raise exception 'NOT_OWNER'; end if;
  if v_mission.status not in ('assigned','in_progress') then raise exception 'INVALID_STATUS'; end if;
  update public.missions set status = 'cancelled', updated_at = now() where id = p_mission_id;
  update public.service_requests set status = 'cancelled', updated_at = now() where id = v_mission.request_id;
  perform public.audit_log('mission_cancel', 'missions', p_mission_id);
  perform public.notify_user(v_mission.provider_id, 'Mission annulée',
    'Le client a annulé la mission.', 'mission', jsonb_build_object('mission_id', p_mission_id));
  return p_mission_id;
end;
$$;

-- ============================================================================
-- RPCs : avis
-- ============================================================================

create or replace function public.create_review(p_mission_id uuid, p_rating integer, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mission public.missions%rowtype;
  v_review_id uuid;
begin
  if p_rating < 1 or p_rating > 5 then raise exception 'INVALID_RATING'; end if;
  select * into v_mission from public.missions where id = p_mission_id;
  if v_mission.id is null then raise exception 'MISSION_NOT_FOUND'; end if;
  if v_mission.status <> 'completed' then raise exception 'MISSION_NOT_COMPLETED'; end if;
  if exists(select 1 from public.service_requests r where r.id = v_mission.request_id and r.customer_id = auth.uid()) then
    -- le client note le prestataire
    insert into public.reviews(mission_id, author_id, provider_id, rating, comment)
    values (p_mission_id, auth.uid(), v_mission.provider_id, p_rating, p_comment)
    on conflict (mission_id, author_id) do update set rating = excluded.rating, comment = excluded.comment
    returning id into v_review_id;
  else
    raise exception 'REVIEWER_NOT_ALLOWED';
  end if;

  update public.provider_profiles pp
  set rating = (select round(avg(r.rating)::numeric, 2) from public.reviews r where r.provider_id = pp.id)
  where pp.id = v_mission.provider_id;

  perform public.audit_log('review_create', 'reviews', v_review_id, jsonb_build_object('rating', p_rating));
  return v_review_id;
end;
$$;

-- ============================================================================
-- RPCs : notifications
-- ============================================================================

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.notifications set read_at = now()
  where id = p_notification_id and user_id = auth.uid();
end;
$$;

create or replace function public.mark_all_notifications_read()
returns void
language sql
security definer
set search_path = public
as $$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null;
$$;

-- ============================================================================
-- RPCs : prestataire
-- ============================================================================

create or replace function public.apply_provider(p_vehicle_type text default null, p_service_radius_km numeric default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  update public.profiles set role = 'provider' where id = auth.uid();
  insert into public.provider_profiles(id, vehicle_type, service_radius_km)
  values (auth.uid(), p_vehicle_type, p_service_radius_km)
  on conflict (id) do nothing
  returning id into v_id;
  perform public.audit_log('provider_apply', 'provider_profiles', auth.uid());
  return v_id;
end;
$$;

create or replace function public.set_availability(p_available boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.provider_profiles set available = p_available, updated_at = now() where id = auth.uid();
$$;

-- ============================================================================
-- RPCs admin (toutes auditées, autorisation vérifiée)
-- ============================================================================

create or replace function public.admin_set_user_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  if p_role = 'admin' and not exists(select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'ADMIN_REQUIRED';
  end if;
  update public.profiles set role = p_role, updated_at = now() where id = p_user_id;
  perform public.audit_log('admin_role_change', 'profiles', p_user_id, jsonb_build_object('role', p_role));
end;
$$;

create or replace function public.admin_set_provider_status(p_provider_id uuid, p_status public.provider_status)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  update public.provider_profiles set status = p_status, updated_at = now() where id = p_provider_id;
  perform public.audit_log('admin_provider_status', 'provider_profiles', p_provider_id, jsonb_build_object('status', p_status));
end;
$$;

create or replace function public.admin_refund_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  update public.payments set status = 'refunded'
  where id = p_payment_id and status in ('paid','authorized');
  perform public.audit_log('admin_refund', 'payments', p_payment_id);
end;
$$;

create or replace function public.admin_create_payout(p_provider_id uuid, p_amount numeric, p_method public.payment_method)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet uuid;
  v_payout_id uuid;
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  if p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  select id into v_wallet from public.wallets where user_id = p_provider_id for update;
  if v_wallet is null then raise exception 'WALLET_NOT_FOUND'; end if;
  if (select balance from public.wallets where id = v_wallet) < p_amount then raise exception 'INSUFFICIENT_BALANCE'; end if;

  insert into public.payouts(provider_id, amount, method, created_by)
  values (p_provider_id, p_amount, p_method, auth.uid())
  returning id into v_payout_id;

  insert into public.wallet_transactions(wallet_id, amount, type, reference_type, reference_id, description)
  values (v_wallet, p_amount, 'debit', 'payout', v_payout_id, 'Versement effectué');
  update public.wallets set balance = balance - p_amount, updated_at = now() where id = v_wallet;

  perform public.audit_log('admin_payout', 'payouts', v_payout_id, jsonb_build_object('amount', p_amount));
  perform public.notify_user(p_provider_id, 'Versement initié', 'Votre versement est en cours de traitement.', 'payment',
    jsonb_build_object('payout_id', v_payout_id));
  return v_payout_id;
end;
$$;

create or replace function public.admin_resolve_dispute(p_dispute_id uuid, p_status text, p_resolution text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  if p_status not in ('resolved','dismissed') then raise exception 'INVALID_STATUS'; end if;
  update public.disputes set status = p_status, resolution = p_resolution, resolved_by = auth.uid(), resolved_at = now(), updated_at = now()
  where id = p_dispute_id and status in ('open','under_review');
  perform public.audit_log('admin_dispute', 'disputes', p_dispute_id, jsonb_build_object('status', p_status));
end;
$$;

create or replace function public.admin_update_ticket(p_ticket_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  update public.support_tickets set status = p_status, updated_at = now() where id = p_ticket_id;
  perform public.audit_log('admin_ticket', 'support_tickets', p_ticket_id, jsonb_build_object('status', p_status));
end;
$$;

create or replace function public.admin_notify(p_user_id uuid, p_title text, p_body text, p_type text default 'admin')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  perform public.notify_user(p_user_id, p_title, p_body, p_type);
  perform public.audit_log('admin_notify', 'notifications', null, jsonb_build_object('user_id', p_user_id));
end;
$$;

create or replace function public.admin_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_stats jsonb;
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'providers', (select count(*) from public.provider_profiles),
    'pending_verifications', (select count(*) from public.provider_profiles where status = 'pending'),
    'requests', (select count(*) from public.service_requests),
    'missions', (select count(*) from public.missions),
    'active_missions', (select count(*) from public.missions where status in ('assigned','in_progress')),
    'revenue', (select coalesce(sum(amount), 0) from public.payments where status in ('paid','authorized')),
    'open_tickets', (select count(*) from public.support_tickets where status = 'open'),
    'open_disputes', (select count(*) from public.disputes where status in ('open','under_review'))
  ) into v_stats;
  return v_stats;
end;
$$;

-- Le client peut supprimer un brouillon (seul état autorisé en écriture directe)
create policy requests_customer_delete on public.service_requests for delete to authenticated
  using (customer_id = auth.uid() and status = 'draft');

-- ============================================================================
-- Moindre privilège : les RPC sensibles ne sont pas exécutables par les utilisateurs anonymes
-- ============================================================================

revoke execute on function public.handle_new_user() from public;
revoke execute on function public.audit_log(text, text, uuid, jsonb) from anon;
revoke execute on function public.notify_user(uuid, text, text, text, jsonb) from anon;
revoke execute on function public.provider_verified() from anon;
revoke execute on function public.submit_request(uuid) from anon;
revoke execute on function public.cancel_request(uuid) from anon;
revoke execute on function public.accept_offer(uuid) from anon;
revoke execute on function public.start_mission(uuid) from anon;
revoke execute on function public.complete_mission(uuid) from anon;
revoke execute on function public.cancel_mission(uuid) from anon;
revoke execute on function public.create_review(uuid, integer, text) from anon;
revoke execute on function public.mark_notification_read(uuid) from anon;
revoke execute on function public.mark_all_notifications_read() from anon;
revoke execute on function public.apply_provider(text, numeric) from anon;
revoke execute on function public.set_availability(boolean) from anon;
revoke execute on function public.admin_set_user_role(uuid, public.user_role) from anon;
revoke execute on function public.admin_set_provider_status(uuid, public.provider_status) from anon;
revoke execute on function public.admin_refund_payment(uuid) from anon;
revoke execute on function public.admin_create_payout(uuid, numeric, public.payment_method) from anon;
revoke execute on function public.admin_resolve_dispute(uuid, text, text) from anon;
revoke execute on function public.admin_update_ticket(uuid, text) from anon;
revoke execute on function public.admin_notify(uuid, text, text, text) from anon;
revoke execute on function public.admin_stats() from anon;

-- ============================================================================
-- Triggers updated_at sur les nouvelles tables
-- ============================================================================

create trigger offers_updated before update on public.mission_offers for each row execute function public.set_updated_at();
create trigger wallets_updated before update on public.wallets for each row execute function public.set_updated_at();
create trigger payouts_updated before update on public.payouts for each row execute function public.set_updated_at();
create trigger disputes_updated before update on public.disputes for each row execute function public.set_updated_at();
create trigger settings_updated before update on public.platform_settings for each row execute function public.set_updated_at();

-- ============================================================================
-- Realtime : publication des tables écoutées par le client (missions, messages)
-- Les tables créées par SQL ne rejoignent pas automatiquement supabase_realtime.
-- ============================================================================

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'missions') then
    alter publication supabase_realtime add table public.missions;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
