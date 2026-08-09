import type { InfiniteData } from '@tanstack/react-query';
import type { Message } from '@/infrastructure/supabase/types';
import { applyRealtimeEvent } from '../messaging.hooks';
import { canEditMessage } from '../hooks/useMessageActions';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

function msg(id: string, created: string, over: Partial<Message> = {}): Message {
  return {
    id,
    mission_id: 'm-1',
    sender_id: 'u1',
    body: null,
    body_ciphertext: null,
    body_iv: null,
    crypto_version: 2,
    sender_eph_pub: null,
    sender_key_wrap: null,
    sender_key_iv: null,
    read_at: null,
    created_at: created,
    reply_to_id: null,
    edited_at: null,
    deleted_at: null,
    deleted_by: null,
    deleted_for_all: false,
    media_type: null,
    media_url: null,
    media_name: null,
    media_size: null,
    voice_duration: null,
    media_key_enc: null,
    media_iv: null,
    ...over,
  };
}

function data(pages: Message[][]): InfiniteData<Message[]> {
  return { pages, pageParams: [null] };
}

describe('realtime → cache React Query', () => {
  test('INSERT : le nouveau message est inséré en tête de la première page', () => {
    const base = data([[msg('old', '2026-01-01T00:00:00Z')]]);
    const next = applyRealtimeEvent(base, {
      eventType: 'INSERT',
      new: msg('new', '2026-01-01T00:05:00Z'),
      old: null,
    });
    expect(next!.pages[0]!.map((m) => m.id)).toEqual(['new', 'old']);
  });

  test('INSERT : un message déjà présent n’est pas dupliqué', () => {
    const base = data([[msg('new', '2026-01-01T00:05:00Z')]]);
    const next = applyRealtimeEvent(base, {
      eventType: 'INSERT',
      new: msg('new', '2026-01-01T00:05:00Z'),
      old: null,
    });
    expect(next!.pages[0]!).toHaveLength(1);
  });

  test('UPDATE : remplace le message en place', () => {
    const base = data([[msg('a', '2026-01-01T00:00:00Z', { body: 'avant' })]]);
    const next = applyRealtimeEvent(base, {
      eventType: 'UPDATE',
      new: msg('a', '2026-01-01T00:00:00Z', { body: 'après' }),
      old: msg('a', '2026-01-01T00:00:00Z', { body: 'avant' }),
    });
    expect(next!.pages[0]![0]!.body).toBe('après');
  });

  test('UPDATE : conserve la citation (reply_to) déjà jointe', () => {
    const quoted = msg('q', '2026-01-01T00:00:00Z');
    const base = data([[msg('a', '2026-01-01T00:01:00Z', { reply_to: quoted })]]);
    const next = applyRealtimeEvent(base, {
      eventType: 'UPDATE',
      new: msg('a', '2026-01-01T00:01:00Z', { body: 'x' }), // sans reply_to
      old: null,
    });
    expect(next!.pages[0]![0]!.reply_to?.id).toBe('q');
  });

  test('DELETE : retire le message de la page', () => {
    const base = data([[msg('a', '2026-01-01T00:00:00Z'), msg('b', '2026-01-01T00:01:00Z')]]);
    const next = applyRealtimeEvent(base, {
      eventType: 'DELETE',
      new: {} as Message,
      old: msg('a', '2026-01-01T00:00:00Z'),
    });
    expect(next!.pages[0]!.map((m) => m.id)).toEqual(['b']);
  });

  test('événements sur cache vide : pas de crash, retour tel quel', () => {
    const next = applyRealtimeEvent(undefined, { eventType: 'INSERT', new: msg('a', 'x'), old: null });
    expect(next).toBeUndefined();
  });
});

describe('fenêtre d’édition (15 minutes)', () => {
  const NOW = new Date('2026-01-01T12:00:00Z').getTime();

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('édition autorisée dans les 15 minutes', () => {
    const m = msg('a', new Date(NOW - 5 * 60 * 1000).toISOString());
    expect(canEditMessage(m, 'u1')).toBe(true);
  });

  test('édition refusée après 15 minutes', () => {
    const m = msg('a', new Date(NOW - 16 * 60 * 1000).toISOString());
    expect(canEditMessage(m, 'u1')).toBe(false);
  });

  test('édition refusée si on n’est pas l’auteur', () => {
    const m = msg('a', new Date(NOW - 1000).toISOString());
    expect(canEditMessage(m, 'u2')).toBe(false);
  });

  test('édition refusée sur un message supprimé', () => {
    const m = msg('a', new Date(NOW - 1000).toISOString(), { deleted_for_all: true });
    expect(canEditMessage(m, 'u1')).toBe(false);
  });
});
