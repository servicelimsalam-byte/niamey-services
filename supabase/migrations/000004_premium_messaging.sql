-- 000004_premium_messaging.sql
-- Messagerie premium :
--   * messages enrichis : reply (réponse), édition (fenêtre 15 min), suppression
--     (pour moi / pour tous, suppression douce conservant l'audit), médias, vocal ;
--   * conversation_state : archivage, muet, dernière lecture, compteur non-lus ;
--   * deleted_messages : "supprimer pour moi" (par utilisateur, sans détruire l'audit) ;
--   * RPC SECURITY DEFINER pour toutes les mutations sensibles ;
--   * bucket Storage privé chat-media (politiques par participation à la mission) ;
--   * realtime déjà actif sur messages (000002/000003).

-- ============================================================================
-- 1. Enrichissement de messages
-- ============================================================================

alter table public.messages alter column body drop not null;
alter table public.messages drop constraint if exists messages_body_check;

alter table public.messages
  add column if not exists reply_to_id uuid references public.messages(id) on delete set null,
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references public.profiles(id),
  add column if not exists deleted_for_all boolean not null default false,
  add column if not exists media_type text check (media_type in ('image','video','voice','file')),
  add column if not exists media_url text,
  add column if not exists media_name text,
  add column if not exists media_size bigint check (media_size is null or media_size >= 0),
  add column if not exists voice_duration numeric(6,2) check (voice_duration is null or voice_duration > 0);

alter table public.messages add constraint messages_content_check
  check (body is not null or media_url is not null);

create index if not exists idx_messages_created_desc on public.messages(mission_id, created_at desc);
create index if not exists idx_messages_reply on public.messages(reply_to_id);
create index if not exists idx_messages_media on public.messages(mission_id) where media_url is not null;
create index if not exists idx_messages_deleted on public.messages(mission_id) where deleted_for_all;

-- ============================================================================
-- 2. conversation_state (état par utilisateur et par mission)
-- ============================================================================

create table if not exists public.conversation_state (
  user_id uuid not null references public.profiles(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  archived_at timestamptz,
  muted boolean not null default false,
  last_read_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, mission_id)
);

alter table public.conversation_state enable row level security;

create policy conv_state_own on public.conversation_state for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================================
-- 3. deleted_messages ("supprimer pour moi")
-- ============================================================================

create table if not exists public.deleted_messages (
  user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  deleted_at timestamptz not null default now(),
  primary key (user_id, message_id)
);

alter table public.deleted_messages enable row level security;

create policy deleted_own on public.deleted_messages for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================================
-- 4. RLS messages : masquer les supprimés, autoriser texte + média
-- ============================================================================

drop policy if exists messages_participant_select on public.messages;
create policy messages_participant_select on public.messages for select to authenticated
  using (
    (sender_id = auth.uid() or public.mission_participant(mission_id))
    and deleted_for_all = false
    and not exists (
      select 1 from public.deleted_messages dm
      where dm.message_id = messages.id and dm.user_id = auth.uid()
    )
  );

drop policy if exists messages_participant_insert on public.messages;
create policy messages_participant_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.mission_participant(mission_id)
    and (body is not null or media_url is not null)
    and deleted_for_all = false
    and deleted_at is null
  );

-- Les mises à jour directes restent bloquées (édition et suppression via RPC uniquement).
drop policy if exists messages_participant_update on public.messages;
drop policy if exists messages_participant_delete on public.messages;
revoke update, delete on public.messages from authenticated, anon;

-- ============================================================================
-- 5. RPC : envoyer un message (texte / média / vocal / réponse)
-- ============================================================================

create or replace function public.send_message(
  p_mission_id uuid,
  p_body text default null,
  p_reply_to_id uuid default null,
  p_media_type text default null,
  p_media_url text default null,
  p_media_name text default null,
  p_media_size bigint default null,
  p_voice_duration numeric default null
)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.messages;
begin
  if not public.mission_participant(p_mission_id) then raise exception 'NOT_PARTICIPANT'; end if;
  if nullif(trim(coalesce(p_body, '')), '') is null and p_media_url is null then
    raise exception 'EMPTY_MESSAGE';
  end if;
  if p_media_type is not null and p_media_type not in ('image','video','voice','file') then
    raise exception 'INVALID_MEDIA_TYPE';
  end if;
  if p_media_url is not null and p_media_type is null then raise exception 'MEDIA_TYPE_REQUIRED'; end if;
  if p_reply_to_id is not null and not exists (
    select 1 from public.messages m where m.id = p_reply_to_id and m.mission_id = p_mission_id
  ) then raise exception 'REPLY_NOT_FOUND'; end if;

  insert into public.messages(
    mission_id, sender_id, body, reply_to_id,
    media_type, media_url, media_name, media_size, voice_duration
  )
  values (
    p_mission_id, auth.uid(), nullif(trim(p_body), ''), p_reply_to_id,
    p_media_type, p_media_url, p_media_name, p_media_size, p_voice_duration
  )
  returning * into v_msg;

  return v_msg;
end;
$$;

-- ============================================================================
-- 6. RPC : modifier un message (fenêtre 15 minutes, auteur uniquement)
-- ============================================================================

create or replace function public.edit_message(p_message_id uuid, p_body text)
returns public.messages
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.messages;
begin
  select * into v_msg from public.messages where id = p_message_id for update;
  if v_msg.id is null then raise exception 'MESSAGE_NOT_FOUND'; end if;
  if v_msg.sender_id <> auth.uid() then raise exception 'NOT_SENDER'; end if;
  if v_msg.deleted_for_all or v_msg.deleted_at is not null then raise exception 'MESSAGE_DELETED'; end if;
  if now() > v_msg.created_at + interval '15 minutes' then raise exception 'EDIT_WINDOW_EXPIRED'; end if;
  if nullif(trim(p_body), '') is null then raise exception 'EMPTY_MESSAGE'; end if;

  update public.messages set body = trim(p_body), edited_at = now() where id = p_message_id
  returning * into v_msg;
  return v_msg;
end;
$$;

-- ============================================================================
-- 7. RPC : supprimer un message (mode 'me' | 'all')
-- ============================================================================

create or replace function public.delete_message(p_message_id uuid, p_mode text default 'me')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.messages;
begin
  select * into v_msg from public.messages where id = p_message_id for update;
  if v_msg.id is null then raise exception 'MESSAGE_NOT_FOUND'; end if;
  if not public.mission_participant(v_msg.mission_id) then raise exception 'NOT_PARTICIPANT'; end if;

  if p_mode = 'all' then
    if v_msg.sender_id <> auth.uid() then raise exception 'NOT_SENDER'; end if;
    if v_msg.deleted_for_all then raise exception 'ALREADY_DELETED'; end if;
    update public.messages
    set deleted_at = now(), deleted_by = auth.uid(), deleted_for_all = true
    where id = p_message_id;
    perform public.audit_log('message_delete_all', 'messages', p_message_id);
  elsif p_mode = 'me' then
    insert into public.deleted_messages(user_id, message_id)
    values (auth.uid(), p_message_id) on conflict do nothing;
  else
    raise exception 'INVALID_MODE';
  end if;
end;
$$;

-- ============================================================================
-- 8. RPC : conversation (archiver / désarchiver / marquer lu)
-- ============================================================================

create or replace function public.archive_conversation(p_mission_id uuid, p_archived boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.mission_participant(p_mission_id) then raise exception 'NOT_PARTICIPANT'; end if;
  insert into public.conversation_state(user_id, mission_id, archived_at)
  values (auth.uid(), p_mission_id, case when p_archived then now() else null end)
  on conflict (user_id, mission_id)
  do update set archived_at = case when p_archived then now() else null end, updated_at = now();
end;
$$;

create or replace function public.mark_conversation_read(p_mission_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.mission_participant(p_mission_id) then raise exception 'NOT_PARTICIPANT'; end if;
  insert into public.conversation_state(user_id, mission_id, last_read_at)
  values (auth.uid(), p_mission_id, now())
  on conflict (user_id, mission_id)
  do update set last_read_at = now(), updated_at = now();
end;
$$;

create or replace function public.set_conversation_muted(p_mission_id uuid, p_muted boolean default true)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.mission_participant(p_mission_id) then raise exception 'NOT_PARTICIPANT'; end if;
  insert into public.conversation_state(user_id, mission_id, muted)
  values (auth.uid(), p_mission_id, p_muted)
  on conflict (user_id, mission_id)
  do update set muted = p_muted, updated_at = now();
end;
$$;

-- ============================================================================
-- 9. RPC : pagination + recherche des messages
-- ============================================================================

create or replace function public.get_messages(
  p_mission_id uuid,
  p_before timestamptz default null,
  p_limit integer default 50
)
returns setof public.messages
language sql
stable
security definer
set search_path = public
as $$
  select m.*
  from public.messages m
  where m.mission_id = p_mission_id
    and public.mission_participant(p_mission_id)
    and m.deleted_for_all = false
    and not exists (
      select 1 from public.deleted_messages dm
      where dm.message_id = m.id and dm.user_id = auth.uid()
    )
    and (p_before is null or m.created_at < p_before)
  order by m.created_at desc
  limit greatest(1, least(p_limit, 100));
$$;

create or replace function public.search_conversation(
  p_mission_id uuid,
  p_query text,
  p_limit integer default 30
)
returns setof public.messages
language sql
stable
security definer
set search_path = public
as $$
  select m.*
  from public.messages m
  where m.mission_id = p_mission_id
    and public.mission_participant(p_mission_id)
    and m.deleted_for_all = false
    and not exists (
      select 1 from public.deleted_messages dm
      where dm.message_id = m.id and dm.user_id = auth.uid()
    )
    and (m.body ilike '%' || p_query || '%')
  order by m.created_at desc
  limit greatest(1, least(p_limit, 100));
$$;

-- ============================================================================
-- 10. RPC : résumé des conversations (liste messages)
-- ============================================================================

create or replace function public.conversations_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select coalesce(
    jsonb_agg(jsonb_build_object(
      'mission_id', t.mission_id,
      'status', t.status,
      'service_id', t.service_id,
      'service_name', t.service_name,
      'other_id', t.other_id,
      'other_name', t.other_name,
      'pickup_address', t.pickup_address,
      'dropoff_address', t.dropoff_address,
      'quoted_amount', t.quoted_amount,
      'scheduled_at', t.scheduled_at,
      'last_message_id', t.last_message_id,
      'last_message_body', t.last_message_body,
      'last_message_at', t.last_message_at,
      'last_message_sender_id', t.last_message_sender_id,
      'unread_count', t.unread_count,
      'archived', t.archived,
      'muted', t.muted
    ) order by t.last_message_at desc nulls last),
    '[]'::jsonb
  )
  into v_result
  from (
    select
      m.id as mission_id,
      m.status as status,
      s.id as service_id,
      s.name as service_name,
      other.id as other_id,
      other.full_name as other_name,
      r.pickup_address,
      r.dropoff_address,
      r.quoted_amount,
      r.scheduled_at,
      lm.id as last_message_id,
      lm.body as last_message_body,
      lm.created_at as last_message_at,
      lm.sender_id as last_message_sender_id,
      cs.archived_at is not null as archived,
      coalesce(cs.muted, false) as muted,
      (
        select count(*)::int from public.messages u
        where u.mission_id = m.id
          and u.sender_id <> auth.uid()
          and u.deleted_for_all = false
          and not exists (
            select 1 from public.deleted_messages dm
            where dm.message_id = u.id and dm.user_id = auth.uid()
          )
          and (cs.last_read_at is null or u.created_at > cs.last_read_at)
      ) as unread_count
    from public.missions m
    join public.service_requests r on r.id = m.request_id
    join public.services s on s.id = r.service_id
    left join public.conversation_state cs on cs.mission_id = m.id and cs.user_id = auth.uid()
    left join public.profiles other on other.id =
      case when m.provider_id = auth.uid() then r.customer_id else m.provider_id end
    left join lateral (
      select lm2.id, lm2.body, lm2.created_at, lm2.sender_id
      from public.messages lm2
      where lm2.mission_id = m.id
        and lm2.deleted_for_all = false
        and not exists (
          select 1 from public.deleted_messages dm
          where dm.message_id = lm2.id and dm.user_id = auth.uid()
        )
      order by lm2.created_at desc
      limit 1
    ) lm on true
    where m.provider_id = auth.uid() or r.customer_id = auth.uid()
  ) t;

  return v_result;
end;
$$;

-- ============================================================================
-- 11. Storage : bucket privé chat-media + politiques par mission
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('chat-media', 'chat-media', false)
on conflict (id) do nothing;

drop policy if exists chat_media_select on storage.objects;
create policy chat_media_select on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-media'
    and public.mission_participant((storage.foldername(name))[1]::uuid)
  );

drop policy if exists chat_media_insert on storage.objects;
create policy chat_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-media'
    and public.mission_participant((storage.foldername(name))[1]::uuid)
    and (storage.foldername(name))[2] is not null
  );

drop policy if exists chat_media_update on storage.objects;
create policy chat_media_update on storage.objects for update to authenticated
  using (
    bucket_id = 'chat-media'
    and public.mission_participant((storage.foldername(name))[1]::uuid)
  );

drop policy if exists chat_media_delete on storage.objects;
create policy chat_media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-media'
    and public.mission_participant((storage.foldername(name))[1]::uuid)
  );

-- ============================================================================
-- 12. Moindre privilège : les nouvelles RPC ne sont pas exécutables par anon
-- ============================================================================

revoke execute on function public.send_message(uuid, text, uuid, text, text, text, bigint, numeric) from anon;
revoke execute on function public.edit_message(uuid, text) from anon;
revoke execute on function public.delete_message(uuid, text) from anon;
revoke execute on function public.archive_conversation(uuid, boolean) from anon;
revoke execute on function public.mark_conversation_read(uuid) from anon;
revoke execute on function public.set_conversation_muted(uuid, boolean) from anon;
revoke execute on function public.get_messages(uuid, timestamptz, integer) from anon;
revoke execute on function public.search_conversation(uuid, text, integer) from anon;
revoke execute on function public.conversations_list() from anon;
