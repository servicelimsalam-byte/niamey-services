-- 000003_rls_recursion_fix.sql
-- Correction d'une récursion infinie RLS détectée en conditions réelles :
--   service_requests → missions → service_requests → …
-- Les politiques croisées (SELECT sur service_requests qui sous-interroge missions,
-- dont la politique sous-interroge service_requests) déclenchent
-- « infinite recursion detected in policy ».
-- Correctif : déporter les vérifications croisées dans des helpers SECURITY DEFINER
-- (search_path verrouillé) qui, exécutés en tant que propriétaire, contournent la
-- ré-entrée RLS.

-- ============================================================================
-- Helpers SECURITY DEFINER (aucune ré-entrée RLS)
-- ============================================================================

create or replace function public.request_customer(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.service_requests r
    where r.id = p_request_id and r.customer_id = auth.uid()
  );
$$;

create or replace function public.request_provider(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.missions m
    where m.request_id = p_request_id and m.provider_id = auth.uid()
  );
$$;

create or replace function public.request_participant(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.request_customer(p_request_id) or public.request_provider(p_request_id);
$$;

create or replace function public.request_open(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.service_requests r
    where r.id = p_request_id
      and r.status in ('submitted', 'quoted')
      and not exists(select 1 from public.missions m where m.request_id = r.id)
  );
$$;

create or replace function public.mission_participant(p_mission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.missions m
    where m.id = p_mission_id
      and (m.provider_id = auth.uid()
           or exists(select 1 from public.service_requests r
                     where r.id = m.request_id and r.customer_id = auth.uid()))
  );
$$;

-- ============================================================================
-- Réécriture des politiques concernées
-- ============================================================================

drop policy if exists requests_customer_select on public.service_requests;
create policy requests_customer_select on public.service_requests for select to authenticated
  using (customer_id = auth.uid() or public.is_admin() or public.request_provider(id));

drop policy if exists requests_provider_select on public.service_requests;
create policy requests_provider_select on public.service_requests for select to authenticated
  using (public.is_provider() and public.request_open(id));

drop policy if exists missions_participants_select on public.missions;
create policy missions_participants_select on public.missions for select to authenticated
  using (provider_id = auth.uid() or public.request_customer(request_id) or public.is_admin());

drop policy if exists messages_participant_select on public.messages;
create policy messages_participant_select on public.messages for select to authenticated
  using (sender_id = auth.uid() or public.mission_participant(mission_id));

drop policy if exists messages_participant_insert on public.messages;
create policy messages_participant_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.mission_participant(mission_id));

drop policy if exists offers_customer_select on public.mission_offers;
create policy offers_customer_select on public.mission_offers for select to authenticated
  using (public.request_customer(request_id));

drop policy if exists offers_provider_insert on public.mission_offers;
create policy offers_provider_insert on public.mission_offers for insert to authenticated
  with check (provider_id = auth.uid() and public.is_provider() and public.request_open(request_id));

drop policy if exists disputes_participant_select on public.disputes;
create policy disputes_participant_select on public.disputes for select to authenticated
  using (raised_by = auth.uid() or public.is_admin() or public.request_participant(request_id));

drop policy if exists disputes_participant_insert on public.disputes;
create policy disputes_participant_insert on public.disputes for insert to authenticated
  with check (raised_by = auth.uid() and status = 'open' and public.request_participant(request_id));

-- ============================================================================
-- Correction : le prix négocié de l'offre acceptée devient le montant de la mission
-- (sans cela, complete_mission payait le prix de base du service, pas le prix convenu)
-- ============================================================================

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

  if v_mission_id is null then raise exception 'ALREADY_ASSIGNED'; end if;

  update public.mission_offers set status = 'accepted', updated_at = now() where id = p_offer_id;
  update public.mission_offers set status = 'declined', updated_at = now()
    where request_id = v_request.id and id <> p_offer_id and status = 'pending';
  update public.service_requests set status = 'accepted', updated_at = now() where id = v_request.id;
  -- Le prix convenu devient la référence de paiement de la mission
  if v_offer.price is not null then
    update public.service_requests set quoted_amount = v_offer.price where id = v_request.id;
  end if;

  perform public.audit_log('offer_accept', 'missions', v_mission_id, jsonb_build_object('offer_id', p_offer_id));
  perform public.notify_user(v_offer.provider_id, 'Mission confirmée',
    'Une mission vous a été confiée. Consultez vos missions pour démarrer.', 'mission', jsonb_build_object('mission_id', v_mission_id));
  return v_mission_id;
end;
$$;
