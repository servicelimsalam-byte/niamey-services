import { supabase } from '@/infrastructure/supabase/client';
import {
  archiveConversation,
  deleteMessage,
  deleteMessages,
  editMessage,
  getMessages,
  getMissionPubkeys,
  getMissionSessionKeys,
  listConversations,
  markConversationRead,
  searchMessagesLocally,
  sendMessage,
  setConversationMuted,
  setMissionSessionKey,
  setPublicKey,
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

  test('sendMessage sends an encrypted text message (E2EE v2)', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({
      data: { id: 'msg-2', body_ciphertext: 'abc', body_iv: 'def' },
      error: null,
    });
    await sendMessage({
      missionId: 'm-1',
      clientMessageId: 'c0de0000-0000-4000-8000-000000000001',
      cryptoVersion: 2,
      bodyCiphertext: 'abc',
      bodyIv: 'def',
      senderEphPub: 'eph',
      senderKeyWrap: 'wrap',
      senderKeyIv: 'wiv',
      replyToId: 'msg-1',
    });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('send_message', {
      p_client_message_id: 'c0de0000-0000-4000-8000-000000000001',
      p_mission_id: 'm-1',
      p_body_ciphertext: 'abc',
      p_body_iv: 'def',
      p_crypto_version: 2,
      p_sender_eph_pub: 'eph',
      p_sender_key_wrap: 'wrap',
      p_sender_key_iv: 'wiv',
      p_reply_to_id: 'msg-1',
      p_media_type: null,
      p_media_url: null,
      p_media_name: null,
      p_media_size: null,
      p_voice_duration: null,
      p_media_key_enc: null,
      p_media_iv: null,
    });
  });

  test('sendMessage supports voice media with wrapped file key', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: { id: 'msg-3' }, error: null });
    await sendMessage({
      missionId: 'm-1',
      clientMessageId: 'c0de0000-0000-4000-8000-000000000002',
      cryptoVersion: 2,
      bodyCiphertext: null,
      bodyIv: null,
      senderEphPub: 'eph2',
      senderKeyWrap: 'wrap2',
      senderKeyIv: 'wiv2',
      mediaType: 'voice',
      mediaUrl: 'm-1/uuid.enc',
      mediaName: 'voice.m4a',
      mediaSize: 4096,
      voiceDuration: 12.5,
      mediaKeyEnc: 'wrapped',
      mediaIv: 'iv',
    });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('send_message', {
      p_client_message_id: 'c0de0000-0000-4000-8000-000000000002',
      p_mission_id: 'm-1',
      p_body_ciphertext: null,
      p_body_iv: null,
      p_crypto_version: 2,
      p_sender_eph_pub: 'eph2',
      p_sender_key_wrap: 'wrap2',
      p_sender_key_iv: 'wiv2',
      p_reply_to_id: null,
      p_media_type: 'voice',
      p_media_url: 'm-1/uuid.enc',
      p_media_name: 'voice.m4a',
      p_media_size: 4096,
      p_voice_duration: 12.5,
      p_media_key_enc: 'wrapped',
      p_media_iv: 'iv',
    });
  });

  test('editMessage sends encrypted body (E2EE v2)', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: { id: 'msg-1', body_ciphertext: 'x', body_iv: 'y' }, error: null });
    await editMessage({ messageId: 'msg-1', bodyCiphertext: 'x', bodyIv: 'y', cryptoVersion: 2 });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('edit_message', {
      p_message_id: 'msg-1',
      p_body_ciphertext: 'x',
      p_body_iv: 'y',
      p_crypto_version: 2,
      p_sender_eph_pub: null,
      p_sender_key_wrap: null,
      p_sender_key_iv: null,
    });
  });

  test('deleteMessage defaults to "me" mode', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await deleteMessage('msg-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('delete_message', { p_message_id: 'msg-1', p_mode: 'me' });
  });

  test('deleteMessages is a single batch RPC call', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await deleteMessages(['a', 'b', 'c'], 'all');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('delete_messages', { p_ids: ['a', 'b', 'c'], p_mode: 'all' });
  });

  test('deleteMessages skips empty batches', async () => {
    await deleteMessages([]);
    expect(mockSupabase.rpc).not.toHaveBeenCalled();
  });

  test('setPublicKey calls the RPC with the base64 public key', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await setPublicKey('A'.repeat(43));
    expect(mockSupabase.rpc).toHaveBeenCalledWith('set_public_key', { p_key: 'A'.repeat(43) });
  });

  test('getMissionPubkeys returns participant public keys', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [{ user_id: 'u1', public_key: 'k1' }],
      error: null,
    });
    await expect(getMissionPubkeys('m-1')).resolves.toEqual([{ user_id: 'u1', public_key: 'k1' }]);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_mission_pubkeys', { p_mission_id: 'm-1' });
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

  test('search is local over decrypted bodies (E2EE: no server search)', () => {
    const messages = [
      { id: 'a', body: null, body_ciphertext: 'x', media_name: 'contrat.pdf' },
      { id: 'b', body: 'Livraison au petit marché', media_name: null },
      { id: 'c', body: 'Rendez-vous demain', media_name: null },
      { id: 'd', body: null, body_ciphertext: 'x', media_name: 'bon-de-livraison.pdf' },
    ] as never[];
    const found = searchMessagesLocally(messages as never, 'livraison');
    expect(found.map((m) => m.id)).toEqual(['b', 'd']);
  });

  test('RPC errors are propagated', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('EDIT_WINDOW_EXPIRED') });
    await expect(editMessage({ messageId: 'msg-1', bodyCiphertext: 'x', bodyIv: 'y', cryptoVersion: 2 })).rejects.toThrow(
      'EDIT_WINDOW_EXPIRED',
    );
  });

  test('getMissionSessionKeys returns identity + session keys', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [{ user_id: 'u1', identity_key: 'id1', session_key: 'ses1' }],
      error: null,
    });
    await expect(getMissionSessionKeys('m-1')).resolves.toEqual([
      { user_id: 'u1', identity_key: 'id1', session_key: 'ses1' },
    ]);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_mission_session_keys', { p_mission_id: 'm-1' });
  });

  test('setMissionSessionKey publishes the ephemeral session key', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await setMissionSessionKey('m-1', 'SESKEY');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('set_mission_session_key', {
      p_mission_id: 'm-1',
      p_session_pub: 'SESKEY',
    });
  });
});
