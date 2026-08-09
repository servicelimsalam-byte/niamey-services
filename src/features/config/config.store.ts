import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import * as SecureStore from 'expo-secure-store';
import type { AppSettings, FeatureFlag, LegalPage, ThemeSettings } from '@/infrastructure/supabase/types';

const CACHE_KEY = 'niamey.remote-config.v1';

export interface RemoteConfig {
  appSettings: AppSettings | null;
  themeSettings: ThemeSettings | null;
  featureFlags: FeatureFlag[];
  legalPages: LegalPage[];
}

interface ConfigState extends RemoteConfig {
  hydrated: boolean;
  source: 'cache' | 'network' | 'fallback';
  hydrate: () => Promise<void>;
  setConfig: (cfg: RemoteConfig, source: ConfigState['source']) => void;
  isFeatureEnabled: (key: string) => boolean;
}

const FALLBACK: RemoteConfig = {
  appSettings: null,
  themeSettings: null,
  featureFlags: [],
  legalPages: [],
};

async function readCache(): Promise<RemoteConfig | null> {
  try {
    const raw = await SecureStore.getItemAsync(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RemoteConfig;
    if (!parsed || !Array.isArray(parsed.featureFlags)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeCache(cfg: RemoteConfig): Promise<void> {
  try {
    await SecureStore.setItemAsync(CACHE_KEY, JSON.stringify(cfg));
  } catch {
    // Cache indisponible (Expo Go / simulation) : on continue sans persistance.
  }
}

export const useConfigStore = create<ConfigState>((set, get) => ({
  ...FALLBACK,
  hydrated: false,
  source: 'fallback',

  hydrate: async () => {
    const cached = await readCache();
    if (cached) {
      set({ ...cached, hydrated: true, source: 'cache' });
    } else {
      set({ hydrated: true, source: 'fallback' });
    }
  },

  setConfig: (cfg, source) => {
    set({ ...cfg, hydrated: true, source });
    void writeCache(cfg);
  },

  isFeatureEnabled: (key) => {
    const flag = get().featureFlags.find((f) => f.key === key);
    return flag ? flag.enabled : false;
  },
}));

export function useRemoteConfig(): RemoteConfig & { hydrated: boolean; source: ConfigState['source'] } {
  // useShallow : évite la boucle infinie de useSyncExternalStore quand le
  // sélecteur retourne un objet neuf à chaque appel.
  return useConfigStore(
    useShallow((s) => ({
      appSettings: s.appSettings,
      themeSettings: s.themeSettings,
      featureFlags: s.featureFlags,
      legalPages: s.legalPages,
      hydrated: s.hydrated,
      source: s.source,
    })),
  );
}

export function useFeatureFlag(key: string): boolean {
  return useConfigStore((s) => s.isFeatureEnabled(key));
}
