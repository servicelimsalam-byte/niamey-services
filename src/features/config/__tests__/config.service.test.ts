import { supabase } from '@/infrastructure/supabase/client';
import {
  adminDeleteLegalPage,
  adminSetFeatureFlag,
  adminUpdateAppSettings,
  adminUpdateThemeSettings,
  adminUpsertLegalPage,
  getAppSettings,
  getFeatureFlags,
  getPublishedPages,
} from '../config.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('config service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('getAppSettings reads the singleton row', async () => {
    mockSupabase.__setChain({ data: { id: true, app_name: 'Niamey Services' }, error: null });
    const result = await getAppSettings();
    expect(result).toMatchObject({ app_name: 'Niamey Services' });
    expect(mockSupabase.from).toHaveBeenCalledWith('app_settings');
  });

  test('getFeatureFlags reads all flags', async () => {
    mockSupabase.__setChain({ data: [{ key: 'wallet', enabled: true }], error: null });
    const flags = await getFeatureFlags();
    expect(flags).toHaveLength(1);
    expect(mockSupabase.from).toHaveBeenCalledWith('feature_flags');
  });

  test('getPublishedPages filters by published status', async () => {
    mockSupabase.__setChain({ data: [{ id: 'p-1', slug: 'terms', status: 'published' }], error: null });
    const pages = await getPublishedPages();
    expect(pages).toHaveLength(1);
    expect(mockSupabase.from).toHaveBeenCalledWith('legal_pages');
  });

  test('adminUpdateAppSettings calls the audited RPC', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await adminUpdateAppSettings({ app_name: 'Nouveau Nom', support_phone: '+22790000000' });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_update_app_settings', {
      p_app_name: 'Nouveau Nom',
      p_short_name: null,
      p_slogan: null,
      p_description: null,
      p_support_phone: '+22790000000',
      p_support_email: null,
      p_logo_url: null,
      p_contact_whatsapp: null,
    });
  });

  test('adminUpdateThemeSettings forwards the palette', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await adminUpdateThemeSettings({ mode: 'dark', gradient_start: '#111827', gradient_end: '#7A5AF8' });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_update_theme_settings', {
      p_mode: 'dark',
      p_primary_color: null,
      p_secondary_color: null,
      p_accent_color: null,
      p_success_color: null,
      p_danger_color: null,
      p_gradient_start: '#111827',
      p_gradient_end: '#7A5AF8',
      p_dark_primary: null,
      p_dark_accent: null,
    });
  });

  test('adminSetFeatureFlag toggles a flag', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await adminSetFeatureFlag('promotions', true, 'Actif');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_set_feature_flag', {
      p_key: 'promotions',
      p_enabled: true,
      p_description: 'Actif',
    });
  });

  test('adminUpsertLegalPage creates and updates', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: 'page-1', error: null });
    await adminUpsertLegalPage({ slug: 'privacy', title: 'Confidentialité', status: 'published' });
    expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_upsert_legal_page', {
      p_page_id: null,
      p_slug: 'privacy',
      p_title: 'Confidentialité',
      p_content: null,
      p_status: 'published',
      p_sort_order: 0,
    });
  });

  test('adminDeleteLegalPage removes a page', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await adminDeleteLegalPage('page-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_delete_legal_page', { p_page_id: 'page-1' });
  });

  test('RPC errors are propagated', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('ADMIN_REQUIRED') });
    await expect(adminSetFeatureFlag('x', true)).rejects.toThrow('ADMIN_REQUIRED');
  });
});
