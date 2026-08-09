import { supabase } from '@/infrastructure/supabase/client';
import type { ConversationSummary, Message, MessageMediaType } from '@/infrastructure/supabase/types';

export const MESSAGES_PAGE_SIZE = 40;
/** Taille maximale d'un média (octets) — évite les buffers mémoires démesurés. */
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;

export interface SendMessageInput {
  missionId: string;
  /** Id généré par le client (uuid v4) — idempotence + replay + AAD. */
  clientMessageId: string;
  cryptoVersion: number;
  /** Base64 du ciphertext AES-256-GCM du texte. */
  bodyCiphertext?: string | null;
  /** Base64 du nonce du chiffrement du texte. */
  bodyIv?: string | null;
  /** Base64 de la clé publique éphémère par message (v2). */
  senderEphPub?: string | null;
  /** Enveloppe de relecture de la clé de message (v2, expéditeur). */
  senderKeyWrap?: string | null;
  senderKeyIv?: string | null;
  replyToId?: string | null;
  mediaType?: MessageMediaType | null;
  /** Chemin objet Storage (jamais d'URL publique). */
  mediaUrl?: string | null;
  mediaName?: string | null;
  mediaSize?: number | null;
  voiceDuration?: number | null;
  /** Enveloppe AES-GCM (avec la clé de MESSAGE) de la clé du fichier. */
  mediaKeyEnc?: string | null;
  mediaIv?: string | null;
}

export interface EditMessageInput {
  messageId: string;
  bodyCiphertext?: string | null;
  bodyIv?: string | null;
  cryptoVersion?: number;
  senderEphPub?: string | null;
  senderKeyWrap?: string | null;
  senderKeyIv?: string | null;
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.rpc('conversations_list');
  if (error) throw error;
  return (data ?? []) as ConversationSummary[];
}

export async function getMessages(
  missionId: string,
  before?: string | null,
  limit: number = MESSAGES_PAGE_SIZE,
): Promise<Message[]> {
  const { data, error } = await supabase.rpc('get_messages', {
    p_mission_id: missionId,
    p_before: before ?? null,
    p_limit: limit,
  });
  if (error) throw error;
  const messages = (data ?? []) as Message[];
  return attachReplies(messages);
}

/**
 * Joint les messages cités (reply_to) : le RPC renvoie setof messages sans
 * la référence imbriquée, on récupère donc les messages cités par un SELECT
 * RLS classique (participant uniquement).
 */
async function attachReplies(messages: Message[]): Promise<Message[]> {
  const replyIds = [...new Set(messages.map((m) => m.reply_to_id).filter((v): v is string => Boolean(v)))];
  if (replyIds.length === 0) return messages;
  const { data, error } = await supabase.from('messages').select('*').in('id', replyIds);
  if (error) {
    // Échec non bloquant : on retourne les messages sans les citations.
    return messages;
  }
  const map = new Map<string, Message>((data as Message[]).map((m) => [m.id, m]));
  return messages.map((m) => (m.reply_to_id && map.has(m.reply_to_id) ? { ...m, reply_to: map.get(m.reply_to_id) ?? null } : m));
}

/** Recherche : locale uniquement (les contenus sont chiffrés côté serveur). */
export function searchMessagesLocally(messages: Message[], query: string): Message[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return messages.filter((m) => {
    if (m.body && m.body.toLowerCase().includes(q)) return true;
    if (m.media_name && m.media_name.toLowerCase().includes(q)) return true;
    return false;
  });
}

export async function sendMessage(input: SendMessageInput): Promise<Message | null> {
  const { data, error } = await supabase.rpc('send_message', {
    p_client_message_id: input.clientMessageId,
    p_mission_id: input.missionId,
    p_body_ciphertext: input.bodyCiphertext ?? null,
    p_body_iv: input.bodyIv ?? null,
    p_crypto_version: input.cryptoVersion,
    p_sender_eph_pub: input.senderEphPub ?? null,
    p_sender_key_wrap: input.senderKeyWrap ?? null,
    p_sender_key_iv: input.senderKeyIv ?? null,
    p_reply_to_id: input.replyToId ?? null,
    p_media_type: input.mediaType ?? null,
    p_media_url: input.mediaUrl ?? null,
    p_media_name: input.mediaName ?? null,
    p_media_size: input.mediaSize ?? null,
    p_voice_duration: input.voiceDuration ?? null,
    p_media_key_enc: input.mediaKeyEnc ?? null,
    p_media_iv: input.mediaIv ?? null,
  });
  if (error) throw error;
  return (data as Message | null) ?? null;
}

export async function editMessage(input: EditMessageInput): Promise<Message | null> {
  const { data, error } = await supabase.rpc('edit_message', {
    p_message_id: input.messageId,
    p_body_ciphertext: input.bodyCiphertext ?? null,
    p_body_iv: input.bodyIv ?? null,
    p_crypto_version: input.cryptoVersion ?? 2,
    p_sender_eph_pub: input.senderEphPub ?? null,
    p_sender_key_wrap: input.senderKeyWrap ?? null,
    p_sender_key_iv: input.senderKeyIv ?? null,
  });
  if (error) throw error;
  return (data as Message | null) ?? null;
}

export async function deleteMessage(messageId: string, mode: 'me' | 'all' = 'me'): Promise<void> {
  const { error } = await supabase.rpc('delete_message', {
    p_message_id: messageId,
    p_mode: mode,
  });
  if (error) throw error;
}

/** Suppression batch (sélection multiple) — une seule transaction côté serveur. */
export async function deleteMessages(messageIds: string[], mode: 'me' | 'all' = 'me'): Promise<void> {
  if (messageIds.length === 0) return;
  const { error } = await supabase.rpc('delete_messages', {
    p_ids: messageIds,
    p_mode: mode,
  });
  if (error) throw error;
}

export async function archiveConversation(missionId: string, archived = true): Promise<void> {
  const { error } = await supabase.rpc('archive_conversation', {
    p_mission_id: missionId,
    p_archived: archived,
  });
  if (error) throw error;
}

export async function markConversationRead(missionId: string): Promise<void> {
  const { error } = await supabase.rpc('mark_conversation_read', { p_mission_id: missionId });
  if (error) throw error;
}

export async function setConversationMuted(missionId: string, muted = true): Promise<void> {
  const { error } = await supabase.rpc('set_conversation_muted', {
    p_mission_id: missionId,
    p_muted: muted,
  });
  if (error) throw error;
}

// --- Clés E2EE v2 ---

export interface MissionSessionKeys {
  user_id: string;
  identity_key: string | null;
  session_key: string | null;
}

export interface MissionPublicKey {
  user_id: string;
  public_key: string | null;
}

export async function getMissionPubkeys(missionId: string): Promise<MissionPublicKey[]> {
  const { data, error } = await supabase.rpc('get_mission_pubkeys', { p_mission_id: missionId });
  if (error) throw error;
  return (data ?? []) as MissionPublicKey[];
}

export async function getMissionSessionKeys(missionId: string): Promise<MissionSessionKeys[]> {
  const { data, error } = await supabase.rpc('get_mission_session_keys', { p_mission_id: missionId });
  if (error) throw error;
  return (data ?? []) as MissionSessionKeys[];
}

export async function setMissionSessionKey(missionId: string, sessionPub: string): Promise<void> {
  const { error } = await supabase.rpc('set_mission_session_key', {
    p_mission_id: missionId,
    p_session_pub: sessionPub,
  });
  if (error) throw error;
}

export async function setPublicKey(publicKey: string): Promise<void> {
  const { error } = await supabase.rpc('set_public_key', { p_key: publicKey });
  if (error) throw error;
}

// --- Médias (Supabase Storage, bucket privé chat-media, contenu chiffré) ---

const MEDIA_BUCKET = 'chat-media';
/** Durée des URLs signées (secondes) — accès authentifié + policy RLS. */
const SIGNED_URL_TTL = 600;

function sanitizeName(name: string): string {
  return name.replace(/[^\w.\-() ]/g, '_').trim().replace(/\s+/g, '_').slice(0, 80);
}

/**
 * Téléverse un média **chiffré** dans le bucket privé. Le chemin retourné est
 * un chemin d'objet (pas une URL publique) : il sera stocké dans
 * `messages.media_url` et résolu par URL signée à la lecture.
 */
export async function uploadMessageMedia(
  missionId: string,
  fileName: string,
  ciphertext: Uint8Array,
): Promise<{ path: string; name: string; size: number }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');

  if (ciphertext.length > MAX_MEDIA_BYTES) {
    throw new Error('MEDIA_TOO_LARGE');
  }

  const ext = fileName.includes('.') ? fileName.split('.').pop() : 'bin';
  const safe = sanitizeName(fileName) || `fichier.${ext}`;
  // Nommage non prédictible, extension neutralisée (.enc) : aucun MIME révélateur.
  const path = `${missionId}/${Date.now()}-${safe}.enc`;

  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, ciphertext, {
    contentType: 'application/octet-stream',
    upsert: false,
  });
  if (error) throw error;
  if (!data?.path) throw new Error('UPLOAD_FAILED');

  return { path: data.path, name: safe, size: ciphertext.length };
}

/**
 * Résout un chemin d'objet privé en URL signée temporaire.
 * La policy `chat_media_select` (participation à la mission) est vérifiée par
 * le serveur : un non-participant n'obtient jamais d'URL.
 */
export async function resolveMediaUrl(missionId: string, path: string): Promise<string | null> {
  // Legacy : les anciens médias stockent une URL publique — la conserver.
  if (/^https?:\/\//i.test(path)) return path;
  const { data, error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function fetchMediaBytes(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export async function deleteMessageMedia(path: string): Promise<void> {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
  if (error) throw error;
}

export function extractMediaPath(mediaUrl: string): string | null {
  const marker = `${MEDIA_BUCKET}/`;
  const idx = mediaUrl.indexOf(marker);
  if (idx < 0) return mediaUrl;
  return (mediaUrl.slice(idx + marker.length).split('?')[0] ?? null) || null;
}

// --- Realtime ---

export interface RealtimeMessagePayload {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE';
  new: Message;
  old: Message | null;
}

export function subscribeConversation(
  missionId: string,
  onMessage: (payload: RealtimeMessagePayload) => void,
  onMissionUpdate?: () => void,
  onResync?: () => void,
) {
  const channel = supabase
    .channel(`conversation-${missionId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `mission_id=eq.${missionId}` },
      (payload) =>
        onMessage({
          eventType: 'INSERT',
          new: payload.new as Message,
          old: null,
        }),
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'messages', filter: `mission_id=eq.${missionId}` },
      (payload) =>
        onMessage({
          eventType: 'UPDATE',
          new: payload.new as Message,
          old: (payload.old as Message) ?? null,
        }),
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'messages', filter: `mission_id=eq.${missionId}` },
      (payload) =>
        onMessage({
          eventType: 'DELETE',
          new: {} as Message,
          old: (payload.old as Message) ?? null,
        }),
    );
  if (onMissionUpdate) {
    channel.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'missions', filter: `id=eq.${missionId}` },
      onMissionUpdate,
    );
  }
  channel.subscribe((status) => {
    // Perte de connexion / timeout : on demande une resynchronisation propre.
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      onResync?.();
    }
  });
  return () => {
    supabase.removeChannel(channel);
  };
}
