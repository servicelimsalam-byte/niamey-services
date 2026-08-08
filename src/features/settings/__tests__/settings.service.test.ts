import { supabase } from '@/infrastructure/supabase/client';
import { getMySettings, upsertSettings } from '../settings.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('settings.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('getMySettings retourne les préférences du user connecté', async () => {
    mockSupabase.__setChain({
      data: { user_id: 'user-1', locale: 'fr', notifications_enabled: false, push_enabled: true, email_notifications: true, theme_mode: 'dark', updated_at: '2026-01-01T00:00:00Z' },
      error: null,
    });
    const settings = await getMySettings();
    expect(settings?.theme_mode).toBe('dark');
    expect(settings?.notifications_enabled).toBe(false);
    expect(mockSupabase.from).toHaveBeenCalledWith('user_settings');
  });

  test('getMySettings retourne null sans résultat', async () => {
    mockSupabase.__setChain({ data: null, error: null });
    await expect(getMySettings()).resolves.toBeNull();
  });

  test('upsertSettings appelle la RPC avec les valeurs', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await upsertSettings({ notifications_enabled: false, theme_mode: 'dark' });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('upsert_user_settings', {
      p_locale: 'fr',
      p_notifications_enabled: false,
      p_push_enabled: true,
      p_email_notifications: true,
      p_theme_mode: 'dark',
    });
  });

  test('upsertSettings propage les erreurs', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('INVALID_THEME') });
    await expect(upsertSettings({ theme_mode: 'dark' })).rejects.toThrow('INVALID_THEME');
  });
});
