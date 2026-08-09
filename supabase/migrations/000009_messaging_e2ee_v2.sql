-- 000009_messaging_e2ee_v2.sql
-- Durcissement du protocole E2EE — version 2 (X3DH-lite par message).
-- Référence : docs/security/messaging-encryption.md
--
-- Ce que corrige la v2 par rapport à la v1 (migration 000008) :
--   * Forward secrecy : chaque message est chiffré avec une clé dérivée d'une
--     clé éphémère par message + d'une clé de session de mission éphémère.
--     Une compromission des clés d'identité statiques ne permet plus de
--     déchiffrer les messages passés.
--   * AAD : le ciphertext est lié cryptographiquement au contexte
--     (mission, message, expéditeur, version) — impossible de déplacer un
--     message vers une autre conversation.
--   * Versionnage : `messages.crypto_version` (1 = legacy v1, 2 = v2).
--   * Idempotence / replay : l'id du message est généré par le client
--     (`client_message_id`) ; un INSERT en conflit retourne la ligne existante
--     (aucun doublon, aucun écrasement).
--   * La v1 gardait une clé de conversation statique dérivée des clés
--     d'identité ; la v2 supprime ce mode pour les nouveaux messages et
--     remplace le « fallback clé locale aléatoire » par une machine à états
--     explicite (clé de session en attente) — jamais un message ne doit être
--     envoyé sans pouvoir être déchiffré par son destinataire.
--
-- Aucune clé privée n'est stockée ici : seulement des ciphertexts, des nonces
-- et des clés publiques (identité + session de mission).
--
-- Idempotente : ré-applicable sans erreur.

-- ============================================================================
-- 1. Colonnes v2 sur messages
-- ============================================================================

alter table public.messages
  add column if not exists crypto_version int not null default 1,
  add column if not exists sender_eph_pub text,
  add column if not exists sender_key_wrap text,
  add column if not exists sender_key_iv text;

-- Cohérence : une ligne v2 (texte chiffré) exige clé éphémère + enveloppe de
-- relecture (clé de message chiffrée avec la clé de stockage locale de
-- l'expéditeur). Les lignes v1 (legacy) restent sans ces champs.
alter table public.messages drop constraint if exists messages_v2_fields_check;
alter table public.messages add constraint messages_v2_fields_check
  check (
    crypto_version = 1
    or (
      sender_eph_pub is not null
      and (
        (body_ciphertext is not null and sender_key_wrap is not null and sender_key_iv is not null)
        or (media_url is not null and media_key_enc is not null and media_iv is not null)
      )
    )
  );

-- Index de pagination de get_messages (p_before + tri created_at).
create index if not exists messages_mission_created_idx
  on public.messages (mission_id, created_at desc);

-- ============================================================================
-- 2. Clé de session de mission éphémère (X3DH-lite)
--    Chaque participant publie la clé publique d'une session éphémère propre
--    à la mission ; la clé privée de session vit uniquement sur l'appareil et
--    est supprimée à la fin de la mission (forward secrecy).
-- ============================================================================

alter table public.missions
  add column if not exists session_pub_client text,
  add column if not exists session_pub_provider text;

-- RPC : publier (ou faire tourner) la clé de session de mission de l'appelant.
create or replace function public.set_mission_session_key(p_mission_id uuid, p_session_pub text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_missions public.missions;
begin
  if p_session_pub is null or p_session_pub !~ '^[A-Za-z0-9+/]+={0,2}$' or length(p_session_pub) not between 43 and 64 then
    raise exception 'INVALID_SESSION_KEY';
  end if;

  select * into v_missions from public.missions where id = p_mission_id for update;
  if v_missions.id is null then raise exception 'MISSION_NOT_FOUND'; end if;
  if not public.mission_participant(p_mission_id) then raise exception 'NOT_PARTICIPANT'; end if;

  v_role := case
    when v_missions.provider_id = auth.uid() then 'provider'
    when (select customer_id from public.service_requests where id = v_missions.request_id) = auth.uid() then 'client'
    else null
  end;
  if v_role is null then raise exception 'NOT_PARTICIPANT'; end if;

  if v_role = 'provider' then
    update public.missions set session_pub_provider = p_session_pub, updated_at = now() where id = p_mission_id;
  else
    update public.missions set session_pub_client = p_session_pub, updated_at = now() where id = p_mission_id;
  end if;

  perform public.audit_log('mission_session_key_published', 'missions', p_mission_id);
end;
$$;

-- RPC : clés publiques (identité + session de mission) des participants.
create or replace function public.get_mission_session_keys(p_mission_id uuid)
returns table(user_id uuid, identity_key text, session_key text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id as user_id, p.public_key as identity_key,
         case when p.id = m.provider_id then m.session_pub_provider else m.session_pub_client end as session_key
  from public.missions m
  join public.service_requests r on r.id = m.request_id
  join public.profiles p on p.id in (m.provider_id, r.customer_id)
  where m.id = p_mission_id
    and public.mission_participant(p_mission_id);
$$;

-- ============================================================================
-- 3. RPC : envoyer un message chiffré v2 (idempotent, replay-safe)
-- ============================================================================

drop function if exists public.send_message(uuid, text, text, text, uuid, text, text, text, bigint, numeric, text, text);

create or replace function public.send_message(
  p_client_message_id uuid,
  p_mission_id uuid,
  p_body_ciphertext text default null,
  p_body_iv text default null,
  p_crypto_version int default 2,
  p_sender_eph_pub text default null,
  p_sender_key_wrap text default null,
  p_sender_key_iv text default null,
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
  if p_client_message_id is null then raise exception 'CLIENT_MESSAGE_ID_REQUIRED'; end if;

  -- Idempotence / replay : si l'id a déjà été traité, retourner l'existant
  -- (aucun doublon, aucune écriture supplémentaire, aucun écrasement).
  select * into v_msg from public.messages where id = p_client_message_id;
  if v_msg.id is not null then
    if v_msg.mission_id <> p_mission_id then raise exception 'MESSAGE_ID_MISMATCH'; end if;
    return v_msg;
  end if;

  if not public.mission_participant(p_mission_id) then raise exception 'NOT_PARTICIPANT'; end if;

  -- E2EE : le serveur n'accepte jamais de texte en clair.
  -- Nouveaux écrits : protocole v2 uniquement (le v1 est réservé à la lecture
  -- des messages legacy existants).
  if p_crypto_version <> 2 then raise exception 'INVALID_CRYPTO_VERSION'; end if;
  if p_sender_eph_pub is null then raise exception 'EPH_PUB_REQUIRED'; end if;
  if p_sender_eph_pub !~ '^[A-Za-z0-9+/]+={0,2}$' or length(p_sender_eph_pub) not between 43 and 64 then
    raise exception 'INVALID_EPH_PUB';
  end if;
  if (p_body_ciphertext is not null) <> (p_body_iv is not null) then raise exception 'CIPHERTEXT_INCOMPLETE'; end if;
  if p_body_ciphertext is not null and p_body_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'INVALID_CIPHERTEXT';
  end if;
  if p_body_iv is not null and (length(p_body_iv) < 16 or p_body_iv !~ '^[A-Za-z0-9+/]+={0,2}$') then
    raise exception 'INVALID_IV';
  end if;
  if p_body_ciphertext is not null then
    if p_sender_key_wrap is null or p_sender_key_iv is null then raise exception 'SENDER_KEY_WRAP_REQUIRED'; end if;
    if p_sender_key_wrap !~ '^[A-Za-z0-9+/]+={0,2}$' or p_sender_key_iv !~ '^[A-Za-z0-9+/]+={0,2}$' then
      raise exception 'INVALID_SENDER_KEY_WRAP';
    end if;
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

  -- Insertion avec l'id généré par le client (idempotence par design).
  insert into public.messages(
    id, mission_id, sender_id, body, body_ciphertext, body_iv, reply_to_id,
    media_type, media_url, media_name, media_size, voice_duration,
    media_key_enc, media_iv, crypto_version, sender_eph_pub, sender_key_wrap, sender_key_iv
  )
  values (
    p_client_message_id, p_mission_id, auth.uid(), null, p_body_ciphertext, p_body_iv, p_reply_to_id,
    p_media_type, p_media_url, p_media_name, p_media_size, p_voice_duration,
    p_media_key_enc, p_media_iv, p_crypto_version, p_sender_eph_pub, p_sender_key_wrap, p_sender_key_iv
  )
  on conflict (id) do nothing
  returning * into v_msg;

  -- Cas limite de concurrence : un autre appel a déjà inséré l'id.
  if v_msg.id is null then
    select * into v_msg from public.messages where id = p_client_message_id;
  end if;

  return v_msg;
end;
$$;

-- ============================================================================
-- 4. RPC : modifier un message chiffré (fenêtre 15 min, auteur uniquement, v2)
-- ============================================================================

drop function if exists public.edit_message(uuid, text, text, text);

create or replace function public.edit_message(
  p_message_id uuid,
  p_body_ciphertext text default null,
  p_body_iv text default null,
  p_crypto_version int default 2,
  p_sender_eph_pub text default null,
  p_sender_key_wrap text default null,
  p_sender_key_iv text default null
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
  -- Médias : la clé de fichier est enveloppée avec la clé de MESSAGE ; la
  -- faire tourner détruirait le déchiffrement du média côté destinataire.
  -- L'édition d'un message avec média est donc refusée.
  if v_msg.media_url is not null then raise exception 'MEDIA_EDIT_NOT_ALLOWED'; end if;

  -- E2EE v2 : jamais de plaintext, champs v2 requis.
  -- Nouveaux écrits : protocole v2 uniquement (le v1 est réservé à la lecture
  -- des messages legacy existants).
  if p_crypto_version <> 2 then raise exception 'INVALID_CRYPTO_VERSION'; end if;
  if p_sender_eph_pub is null then raise exception 'EPH_PUB_REQUIRED'; end if;
  if p_sender_eph_pub !~ '^[A-Za-z0-9+/]+={0,2}$' or length(p_sender_eph_pub) not between 43 and 64 then
    raise exception 'INVALID_EPH_PUB';
  end if;
  if (p_body_ciphertext is not null) <> (p_body_iv is not null) then raise exception 'CIPHERTEXT_INCOMPLETE'; end if;
  if p_body_ciphertext is not null and p_body_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'INVALID_CIPHERTEXT';
  end if;
  if p_body_iv is not null and (length(p_body_iv) < 16 or p_body_iv !~ '^[A-Za-z0-9+/]+={0,2}$') then
    raise exception 'INVALID_IV';
  end if;
  if p_body_ciphertext is null then raise exception 'EMPTY_MESSAGE'; end if;
  if p_sender_key_wrap is null or p_sender_key_iv is null then raise exception 'SENDER_KEY_WRAP_REQUIRED'; end if;

  update public.messages
  set body = null,
      body_ciphertext = p_body_ciphertext,
      body_iv = p_body_iv,
      crypto_version = p_crypto_version,
      sender_eph_pub = coalesce(p_sender_eph_pub, sender_eph_pub),
      sender_key_wrap = coalesce(p_sender_key_wrap, sender_key_wrap),
      sender_key_iv = coalesce(p_sender_key_iv, sender_key_iv),
      edited_at = now()
  where id = p_message_id
  returning * into v_msg;
  return v_msg;
end;
$$;

-- ============================================================================
-- 5. conversations_list : exposer les métadonnées v2 du dernier message
--    (crypto_version, clé éphémère, enveloppe de relecture) pour que le
--    client puisse déchiffrer l'aperçu localement.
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
      'other_session_key', t.other_session_key,
      'pickup_address', t.pickup_address,
      'dropoff_address', t.dropoff_address,
      'quoted_amount', t.quoted_amount,
      'scheduled_at', t.scheduled_at,
      'last_message_id', t.last_message_id,
      'last_message_body', t.last_message_body,
      'last_message_body_ciphertext', t.last_message_body_ciphertext,
      'last_message_body_iv', t.last_message_body_iv,
      'last_message_crypto_version', t.last_message_crypto_version,
      'last_message_eph_pub', t.last_message_eph_pub,
      'last_message_sender_key_wrap', t.last_message_sender_key_wrap,
      'last_message_sender_key_iv', t.last_message_sender_key_iv,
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
      case when other.id = m.provider_id then m.session_pub_provider else m.session_pub_client end as other_session_key,
      r.pickup_address,
      r.dropoff_address,
      r.quoted_amount,
      r.scheduled_at,
      lm.id as last_message_id,
      lm.body as last_message_body,
      lm.body_ciphertext as last_message_body_ciphertext,
      lm.body_iv as last_message_body_iv,
      lm.crypto_version as last_message_crypto_version,
      lm.sender_eph_pub as last_message_eph_pub,
      lm.sender_key_wrap as last_message_sender_key_wrap,
      lm.sender_key_iv as last_message_sender_key_iv,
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
      select lm2.id, lm2.body, lm2.body_ciphertext, lm2.body_iv, lm2.crypto_version,
             lm2.sender_eph_pub, lm2.sender_key_wrap, lm2.sender_key_iv,
             lm2.media_type, lm2.created_at, lm2.sender_id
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
-- 6. set_public_key : horodatage du changement (détection multi-appareils)
-- ============================================================================

alter table public.profiles add column if not exists public_key_changed_at timestamptz;

create or replace function public.set_public_key(p_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_key is null or trim(p_key) = '' then
    update public.profiles set public_key = null, public_key_changed_at = now(), updated_at = now()
    where id = auth.uid();
    perform public.audit_log('public_key_removed', 'profiles', auth.uid());
    return;
  end if;

  if length(p_key) not between 43 and 64 then raise exception 'INVALID_PUBLIC_KEY'; end if;
  if p_key !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'INVALID_PUBLIC_KEY'; end if;

  update public.profiles
  set public_key = p_key,
      public_key_changed_at = now(),
      updated_at = now()
  where id = auth.uid();
  perform public.audit_log('public_key_updated', 'profiles', auth.uid());
end;
$$;

-- ============================================================================
-- 7. RLS : les INSERT directs doivent être v2 (clé éphémère présente)
-- ============================================================================

drop policy if exists messages_participant_insert on public.messages;
create policy messages_participant_insert on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.mission_participant(mission_id)
    and deleted_for_all = false
    and deleted_at is null
    and crypto_version = 2
    and sender_eph_pub is not null
    and (
      (body_ciphertext is not null and body_iv is not null and sender_key_wrap is not null and sender_key_iv is not null)
      or (media_url is not null and media_key_enc is not null and media_iv is not null)
    )
  );

-- ============================================================================
-- 8. Purge du plaintext legacy (optionnelle, admin uniquement, auditée)
--    Les lignes v1 créées avant la date donnée voient leur `body` neutralisé
--    (les ciphertexts et métadonnées sont conservés). Ne supprime rien.
-- ============================================================================

create or replace function public.scrub_legacy_message_plaintext(p_older_than timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_older_than is null then raise exception 'OLDER_THAN_REQUIRED'; end if;

  update public.messages
  set body = null
  where crypto_version = 1
    and body is not null
    and created_at < p_older_than;
  get diagnostics v_count = row_count;

  perform public.audit_log('scrub_legacy_plaintext', 'messages', null,
    jsonb_build_object('count', v_count, 'older_than', p_older_than));
  return v_count;
end;
$$;

-- ============================================================================
-- 9. Moindre privilège
-- ============================================================================

revoke execute on function public.send_message(uuid, uuid, text, text, int, text, text, text, uuid, text, text, text, bigint, numeric, text, text) from public;
revoke execute on function public.edit_message(uuid, text, text, int, text, text, text) from public;
revoke execute on function public.set_mission_session_key(uuid, text) from public;
revoke execute on function public.get_mission_session_keys(uuid) from public;
revoke execute on function public.set_public_key(text) from public;
revoke execute on function public.scrub_legacy_message_plaintext(timestamptz) from public;

grant execute on function public.send_message(uuid, uuid, text, text, int, text, text, text, uuid, text, text, text, bigint, numeric, text, text) to authenticated;
grant execute on function public.edit_message(uuid, text, text, int, text, text, text) to authenticated;
grant execute on function public.set_mission_session_key(uuid, text) to authenticated;
grant execute on function public.get_mission_session_keys(uuid) to authenticated;
grant execute on function public.set_public_key(text) to authenticated;
grant execute on function public.scrub_legacy_message_plaintext(timestamptz) to authenticated;
