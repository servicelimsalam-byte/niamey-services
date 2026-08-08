import { supabase } from '@/infrastructure/supabase/client';
import type { ConversationSummary, Message, MessageMediaType } from '@/infrastructure/supabase/types';

export const MESSAGES_PAGE_SIZE = 40;

export interface SendMessageInput {
  missionId: string;
  body?: string | null;
  replyToId?: string | null;
  mediaType?: MessageMediaType | null;
  mediaUrl?: string | null;
  mediaName?: string | null;
  mediaSize?: number | null;
  voiceDuration?: number | null;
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

export async function searchConversation(
  missionId: string,
  query: string,
  limit = 30,
): Promise<Message[]> {
  const { data, error } = await supabase.rpc('search_conversation', {
    p_mission_id: missionId,
    p_query: query,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as Message[];
}

export async function sendMessage(input: SendMessageInput): Promise<Message | null> {
  const { data, error } = await supabase.rpc('send_message', {
    p_mission_id: input.missionId,
    p_body: input.body ?? null,
    p_reply_to_id: input.replyToId ?? null,
    p_media_type: input.mediaType ?? null,
    p_media_url: input.mediaUrl ?? null,
    p_media_name: input.mediaName ?? null,
    p_media_size: input.mediaSize ?? null,
    p_voice_duration: input.voiceDuration ?? null,
  });
  if (error) throw error;
  return (data as Message | null) ?? null;
}

export async function editMessage(messageId: string, body: string): Promise<Message | null> {
  const { data, error } = await supabase.rpc('edit_message', {
    p_message_id: messageId,
    p_body: body,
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

// --- Médias (Supabase Storage, bucket privé chat-media) ---

const MEDIA_BUCKET = 'chat-media';

function sanitizeName(name: string): string {
  return name.replace(/[^\w.\-() ]/g, '_').trim().replace(/\s+/g, '_').slice(0, 80);
}

export async function uploadMessageMedia(
  missionId: string,
  uri: string,
  fileName: string,
): Promise<{ url: string; name: string; size: number }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');

  const ext = fileName.includes('.') ? fileName.split('.').pop() : 'bin';
  const safe = sanitizeName(fileName) || `fichier.${ext}`;
  const path = `${missionId}/${Date.now()}-${safe}`;

  const res = await fetch(uri);
  const blob = await res.blob();

  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, blob, {
    contentType: blob.type || 'application/octet-stream',
    upsert: false,
  });
  if (error) throw error;
  if (!data?.path) throw new Error('UPLOAD_FAILED');

  const { data: urlData } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(data.path);
  return { url: urlData.publicUrl, name: safe, size: blob.size };
}

export async function deleteMessageMedia(path: string): Promise<void> {
  const { error } = await supabase.storage.from(MEDIA_BUCKET).remove([path]);
  if (error) throw error;
}

export function extractMediaPath(publicUrl: string): string | null {
  const marker = `${MEDIA_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx < 0) return null;
  return (publicUrl.slice(idx + marker.length).split('?')[0] ?? null) || null;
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
  channel.subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
