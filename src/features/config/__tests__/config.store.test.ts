import { useConfigStore } from '../config.store';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

describe('config store', () => {
  beforeEach(() => {
    useConfigStore.setState({
      appSettings: null,
      themeSettings: null,
      featureFlags: [],
      legalPages: [],
      hydrated: true,
      source: 'fallback',
    });
  });

  test('hydrated fallback keeps the app usable without network', () => {
    const state = useConfigStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.source).toBe('fallback');
    expect(state.featureFlags).toEqual([]);
  });

  test('isFeatureEnabled returns false for unknown flags', () => {
    expect(useConfigStore.getState().isFeatureEnabled('nonexistent')).toBe(false);
  });

  test('isFeatureEnabled reflects the remote value', () => {
    useConfigStore.getState().setConfig(
      {
        appSettings: null,
        themeSettings: null,
        legalPages: [],
        featureFlags: [
          { key: 'voice_messages', enabled: true, description: null, updated_at: '2026-01-01' },
          { key: 'promotions', enabled: false, description: null, updated_at: '2026-01-01' },
        ],
      },
      'network',
    );
    expect(useConfigStore.getState().isFeatureEnabled('voice_messages')).toBe(true);
    expect(useConfigStore.getState().isFeatureEnabled('promotions')).toBe(false);
    expect(useConfigStore.getState().source).toBe('network');
  });

  test('setConfig persists the new values', () => {
    useConfigStore.getState().setConfig(
      {
        appSettings: { id: true, app_name: 'Test App', short_name: 'Test', slogan: 'S', description: null, support_phone: null, support_email: null, logo_url: null, contact_whatsapp: null, updated_by: null, updated_at: '2026-01-01' },
        themeSettings: null,
        legalPages: [],
        featureFlags: [],
      },
      'network',
    );
    expect(useConfigStore.getState().appSettings?.app_name).toBe('Test App');
  });
});
