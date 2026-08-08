-- 000008_messaging_e2ee.sql
-- Chiffrement de bout en bout de la messagerie.
-- Référence : docs/security/messaging-encryption.md
--
-- Résumé :
--   * messages : colonnes body_ciphertext / body_iv / media_key_enc / media_iv ;
--   * profiles.public_key : clé publique X25519 publiée par l'utilisateur ;
--   * RPC send_message / edit_message étendues (ciphertext + enveloppes de clés) ;
--   * delete_messages (batch) pour la sélection multiple ;
--   * set_public_key / get_mission_pubkeys ;
--   * conversations_list : preview chiffrée (ciphertext + iv) + clé publique de l'autre ;
--   * suppression de search_conversation (recherche SQL sur plaintext incompatible E2EE) ;
--   * RLS : les INSERT directs exigent un contenu chiffré (plus de plaintext).
--
-- Idempotente : ré-applicable sans erreur.

-- ============================================================================
-- 1. Colonnes de chiffrement sur messages
-- ============================================================================

alter table public.messages
  add column if not exists body_ciphertext text,
  add column if not exists body_iv text,
  add column if not exists media_key_enc text,
  add column if not exists media_iv text;

-- Contrainte de contenu : texte (legacy en clair) OU ciphertext OU média.
alter table public.messages drop constraint if exists messages_content_check;
alter table public.messages add constraint messages_content_check
  check (body is not null or body_ciphertext is not null or media_url is not null);

-- Consistance des paires (ciphertext/iv) — sans bloquer les lignes legacy.
alter table public.messages drop constraint if exists messages_ciphertext_pair_check;
alter table public.messages add constraint messages_ciphertext_pair_check
  check (
    (body_ciphertext is null and body_iv is null)
    or (body_ciphertext is not null and body_iv is not null)
  );

-- ============================================================================
-- 2. Clé publique d'identité sur profiles
-- ============================================================================

alter table public.profiles add column if not exists public_key text;

-- ============================================================================
-- 3. RLS : l'insertion directe (hors RPC) doit désormais être chiffrée
-- ============================================================================

drop policy if exists messages_participant_insert on public.messages;
create policy messages_participant_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.mission_participant(mission_id)
    and deleted_for_all = false
    and deleted_at is null
    and (
      (body_ciphertext is not null and body_iv is not null)
      or (media_url is not null and media_key_enc is not null and media_iv is not null)
    )
  );

-- ============================================================================
-- 4. RPC : publication de la clé publique d'identité
-- ============================================================================

create or replace function public.set_public_key(p_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_key is null or trim(p_key) = '' then
    update public.profiles set public_key = null, updated_at = now() where id = auth.uid();
    perform public.audit_log('public_key_removed', 'profiles', auth.uid());
    return;
  end if;

  -- 32 octets => 43/44 caractères en base64, ou 64 en hexadécimal.
  if length(p_key) not between 43 and 64 then
    raise exception 'INVALID_PUBLIC_KEY';
  end if;
  if p_key !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'INVALID_PUBLIC_KEY';
  end if;

  update public.profiles set public_key = p_key, updated_at = now() where id = auth.uid();
  perform public.audit_log('public_key_updated', 'profiles', auth.uid());
end;
$$;

-- RPC : clés publiques des participants d'une mission (participants uniquement).
create or replace function public.get_mission_pubkeys(p_mission_id uuid)
returns table(user_id uuid, public_key text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.public_key
  from public.missions m
  join public.service_requests r on r.id = m.request_id
  join public.profiles p on p.id in (m.provider_id, r.customer_id)
  where m.id = p_mission_id
    and public.mission_participant(p_mission_id);
$$;

-- ============================================================================
-- 5. RPC : envoyer un message chiffré (remplace l'ancienne signature plaintext)
-- ============================================================================

drop function if exists public.send_message(uuid, text, uuid, text, text, text, bigint, numeric);

create or replace function public.send_message(
  p_mission_id uuid,
  p_body text default null,
  p_body_ciphertext text default null,
  p_body_iv text default null,
  p_reply_to_id uuid default null,
  p_media_type text default null,
  p_media_url text default null,
  p_media_name text default null,
  p_media_size bigint default null,
  p_voice_duration numeric default null,
  p_media_key_enc text default null,
  p_media_iv text default null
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

  -- E2EE : le serveur n'accepte plus de texte en clair (un client modifié ne
  -- peut pas stocker de contenu lisible par le serveur via l'API sanctionnée).
  if p_body is not null then raise exception 'PLAINTEXT_NOT_ALLOWED'; end if;
  if (p_body_ciphertext is not null) <> (p_body_iv is not null) then raise exception 'CIPHERTEXT_INCOMPLETE'; end if;
  if p_body_ciphertext is not null and p_body_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'INVALID_CIPHERTEXT';
  end if;
  if p_body_iv is not null and (length(p_body_iv) < 16 or p_body_iv !~ '^[A-Za-z0-9+/]+={0,2}$') then
    raise exception 'INVALID_IV';
  end if;

  -- Contenu requis.
  if p_body_ciphertext is null and p_media_url is null then
    raise exception 'EMPTY_MESSAGE';
  end if;

  -- Média : type requis, pas d'URL publique, clé enveloppée requise.
  if p_media_type is not null and p_media_type not in ('image','video','voice','file') then
    raise exception 'INVALID_MEDIA_TYPE';
  end if;
  if p_media_url is not null and p_media_type is null then raise exception 'MEDIA_TYPE_REQUIRED'; end if;
  if p_media_url is not null then
    if p_media_key_enc is null or p_media_iv is null then raise exception 'MEDIA_KEYS_REQUIRED'; end if;
    if p_media_key_enc !~ '^[A-Za-z0-9+/]+={0,2}$' or p_media_iv !~ '^[A-Za-z0-9+/]+={0,2}$' then
      raise exception 'INVALID_MEDIA_KEYS';
    end if;
    if p_media_url ~* '^https?://' then raise exception 'PUBLIC_URL_NOT_ALLOWED'; end if;
  end if;

  if p_reply_to_id is not null and not exists (
    select 1 from public.messages m where m.id = p_reply_to_id and m.mission_id = p_mission_id
  ) then raise exception 'REPLY_NOT_FOUND'; end if;

  insert into public.messages(
    mission_id, sender_id, body, body_ciphertext, body_iv, reply_to_id,
    media_type, media_url, media_name, media_size, voice_duration,
    media_key_enc, media_iv
  )
  values (
    p_mission_id, auth.uid(), nullif(trim(p_body), ''), p_body_ciphertext, p_body_iv, p_reply_to_id,
    p_media_type, p_media_url, p_media_name, p_media_size, p_voice_duration,
    p_media_key_enc, p_media_iv
  )
  returning * into v_msg;

  return v_msg;
end;
$$;

-- ============================================================================
-- 6. RPC : modifier un message chiffré (fenêtre 15 min, auteur uniquement)
-- ============================================================================

drop function if exists public.edit_message(uuid, text);

create or replace function public.edit_message(
  p_message_id uuid,
  p_body text default null,
  p_body_ciphertext text default null,
  p_body_iv text default null
)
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

  -- E2EE : le serveur n'accepte plus de texte en clair.
  if p_body is not null then raise exception 'PLAINTEXT_NOT_ALLOWED'; end if;
  if (p_body_ciphertext is not null) <> (p_body_iv is not null) then raise exception 'CIPHERTEXT_INCOMPLETE'; end if;
  if p_body_ciphertext is not null and p_body_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'INVALID_CIPHERTEXT';
  end if;
  if p_body_iv is not null and (length(p_body_iv) < 16 or p_body_iv !~ '^[A-Za-z0-9+/]+={0,2}$') then
    raise exception 'INVALID_IV';
  end if;
  if p_body_ciphertext is null then
    raise exception 'EMPTY_MESSAGE';
  end if;

  update public.messages
  set body = case when p_body_ciphertext is null then nullif(trim(p_body), '') else null end,
      body_ciphertext = p_body_ciphertext,
      body_iv = p_body_iv,
      edited_at = now()
  where id = p_message_id
  returning * into v_msg;
  return v_msg;
end;
$$;

-- ============================================================================
-- 7. RPC : suppression batch (sélection multiple)
-- ============================================================================

create or replace function public.delete_messages(p_ids uuid[], p_mode text default 'me')
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.messages;
  v_id uuid;
  v_deleted int := 0;
begin
  if p_ids is null or array_length(p_ids, 1) is null then return; end if;

  foreach v_id in array p_ids loop
    select * into v_msg from public.messages where id = v_id for update;
    if v_msg.id is null then continue; end if;
    if not public.mission_participant(v_msg.mission_id) then raise exception 'NOT_PARTICIPANT'; end if;

    if p_mode = 'all' then
      if v_msg.sender_id <> auth.uid() then raise exception 'NOT_SENDER'; end if;
      if v_msg.deleted_for_all then continue; end if;
      update public.messages
      set deleted_at = now(), deleted_by = auth.uid(), deleted_for_all = true
      where id = v_id;
      v_deleted := v_deleted + 1;
    elsif p_mode = 'me' then
      insert into public.deleted_messages(user_id, message_id)
      values (auth.uid(), v_id) on conflict do nothing;
    else
      raise exception 'INVALID_MODE';
    end if;
  end loop;

  if v_deleted > 0 then
    perform public.audit_log('message_delete_all_batch', 'messages', null,
      jsonb_build_object('count', v_deleted, 'mode', p_mode));
  end if;
end;
$$;

-- ============================================================================
-- 8. conversations_list : preview chiffrée + clé publique de l'autre participant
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
      'other_public_key', t.other_public_key,
      'pickup_address', t.pickup_address,
      'dropoff_address', t.dropoff_address,
      'quoted_amount', t.quoted_amount,
      'scheduled_at', t.scheduled_at,
      'last_message_id', t.last_message_id,
      'last_message_body', t.last_message_body,
      'last_message_body_ciphertext', t.last_message_body_ciphertext,
      'last_message_body_iv', t.last_message_body_iv,
      'last_message_media_type', t.last_message_media_type,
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
      other.public_key as other_public_key,
      r.pickup_address,
      r.dropoff_address,
      r.quoted_amount,
      r.scheduled_at,
      lm.id as last_message_id,
      lm.body as last_message_body,
      lm.body_ciphertext as last_message_body_ciphertext,
      lm.body_iv as last_message_body_iv,
      lm.media_type as last_message_media_type,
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
      select lm2.id, lm2.body, lm2.body_ciphertext, lm2.body_iv, lm2.media_type,
             lm2.created_at, lm2.sender_id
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
-- 9. Recherche SQL sur plaintext : SUPPRIMÉE (incompatible E2EE)
--    La recherche s'effectue localement sur les messages déchiffrés.
-- ============================================================================

drop function if exists public.search_conversation(uuid, text, integer);

-- ============================================================================
-- 10. Moindre privilège
--
-- Le grant par défaut de PostgreSQL est PUBLIC : un `revoke from anon` seul
-- est inefficace. On révoque donc depuis PUBLIC puis on ré-accorde
-- explicitement à authenticated (ou anon pour les lectures de clés publiques
-- dont les participants ont besoin — protégées par la RLS de la fonction).
-- ============================================================================

revoke execute on function public.send_message(uuid, text, text, text, uuid, text, text, text, bigint, numeric, text, text) from public;
revoke execute on function public.edit_message(uuid, text, text, text) from public;
revoke execute on function public.delete_messages(uuid[], text) from public;
revoke execute on function public.set_public_key(text) from public;
revoke execute on function public.get_mission_pubkeys(uuid) from public;

grant execute on function public.send_message(uuid, text, text, text, uuid, text, text, text, bigint, numeric, text, text) to authenticated;
grant execute on function public.edit_message(uuid, text, text, text) to authenticated;
grant execute on function public.delete_messages(uuid[], text) to authenticated;
grant execute on function public.set_public_key(text) to authenticated;
grant execute on function public.get_mission_pubkeys(uuid) to authenticated;
