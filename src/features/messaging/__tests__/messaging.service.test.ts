import { supabase } from '@/infrastructure/supabase/client';
import {
  archiveConversation,
  deleteMessage,
  editMessage,
  getMessages,
  listConversations,
  markConversationRead,
  searchConversation,
  sendMessage,
  setConversationMuted,
} from '../messaging.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('messaging service RPCs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('listConversations calls the conversations_list RPC', async () => {
    const convs = [{ mission_id: 'm-1', unread_count: 2 }];
    mockSupabase.rpc.mockResolvedValueOnce({ data: convs, error: null });
    await expect(listConversations()).resolves.toEqual(convs);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('conversations_list');
  });

  test('getMessages passes mission, before and limit to the RPC', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [{ id: 'msg-1' }], error: null });
    await getMessages('m-1', '2026-01-01T00:00:00Z', 40);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_messages', {
      p_mission_id: 'm-1',
      p_before: '2026-01-01T00:00:00Z',
      p_limit: 40,
    });
  });

  test('sendMessage sends a text message with reply reference', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: { id: 'msg-2', body: 'Bonjour' }, error: null });
    await sendMessage({ missionId: 'm-1', body: 'Bonjour', replyToId: 'msg-1' });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('send_message', {
      p_mission_id: 'm-1',
      p_body: 'Bonjour',
      p_reply_to_id: 'msg-1',
      p_media_type: null,
      p_media_url: null,
      p_media_name: null,
      p_media_size: null,
      p_voice_duration: null,
    });
  });

  test('sendMessage supports voice media', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: { id: 'msg-3' }, error: null });
    await sendMessage({
      missionId: 'm-1',
      body: null,
      mediaType: 'voice',
      mediaUrl: 'https://cdn/voice.m4a',
      voiceDuration: 12.5,
    });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('send_message', {
      p_mission_id: 'm-1',
      p_body: null,
      p_reply_to_id: null,
      p_media_type: 'voice',
      p_media_url: 'https://cdn/voice.m4a',
      p_media_name: null,
      p_media_size: null,
      p_voice_duration: 12.5,
    });
  });

  test('editMessage calls the edit RPC', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: { id: 'msg-1', body: 'Corrigé' }, error: null });
    await editMessage('msg-1', 'Corrigé');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('edit_message', { p_message_id: 'msg-1', p_body: 'Corrigé' });
  });

  test('deleteMessage defaults to "me" mode', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await deleteMessage('msg-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('delete_message', { p_message_id: 'msg-1', p_mode: 'me' });
  });

  test('deleteMessage supports "all" mode', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await deleteMessage('msg-1', 'all');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('delete_message', { p_message_id: 'msg-1', p_mode: 'all' });
  });

  test('archiveConversation archives and unarchives', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
    await archiveConversation('m-1', true);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('archive_conversation', { p_mission_id: 'm-1', p_archived: true });
    await archiveConversation('m-1', false);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('archive_conversation', { p_mission_id: 'm-1', p_archived: false });
  });

  test('markConversationRead and mute call their RPCs', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
    await markConversationRead('m-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('mark_conversation_read', { p_mission_id: 'm-1' });
    await setConversationMuted('m-1', true);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('set_conversation_muted', { p_mission_id: 'm-1', p_muted: true });
  });

  test('searchConversation passes the query', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: [{ id: 'msg-9' }], error: null });
    await searchConversation('m-1', 'livraison');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('search_conversation', {
      p_mission_id: 'm-1',
      p_query: 'livraison',
      p_limit: 30,
    });
  });

  test('RPC errors are propagated', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('EDIT_WINDOW_EXPIRED') });
    await expect(editMessage('msg-1', 'x')).rejects.toThrow('EDIT_WINDOW_EXPIRED');
  });
});
