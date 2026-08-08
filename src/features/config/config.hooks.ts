import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppSettings, FeatureFlag, LegalPage, ThemeSettings } from '@/infrastructure/supabase/types';
import {
  adminDeleteLegalPage,
  adminSetFeatureFlag,
  adminUpdateAppSettings,
  adminUpdateThemeSettings,
  adminUpsertLegalPage,
  getAppSettings,
  getFeatureFlags,
  getPublishedPages,
  getThemeSettings,
} from './config.service';
import { useConfigStore } from './config.store';

async function fetchAll() {
  const [appSettings, themeSettings, featureFlags, legalPages] = await Promise.all([
    getAppSettings().catch(() => null),
    getThemeSettings().catch(() => null),
    getFeatureFlags().catch(() => [] as FeatureFlag[]),
    getPublishedPages().catch(() => [] as LegalPage[]),
  ]);
  return { appSettings, themeSettings, featureFlags, legalPages };
}

/** Hydrate le store depuis Supabase avec fallback cache. Appeler une fois au démarrage. */
export function useHydrateConfig() {
  const setConfig = useConfigStore((s) => s.setConfig);
  const hydrate = useConfigStore((s) => s.hydrate);

  const query = useQuery({
    queryKey: ['remote-config'],
    queryFn: fetchAll,
    staleTime: 5 * 60 * 1000, // 5 min
    refetchInterval: 15 * 60 * 1000, // 15 min
  });

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (query.data) setConfig(query.data, 'network');
  }, [query.data, setConfig]);

  return query;
}

// --- Mutations admin (invalidations + re-hydration) ---

function useConfigInvalidator() {
  const qc = useQueryClient();
  const setConfig = useConfigStore((s) => s.setConfig);
  return {
    invalidate: () => qc.invalidateQueries({ queryKey: ['remote-config'] }),
    refresh: async () => {
      const data = await fetchAll();
      setConfig(data, 'network');
      qc.setQueryData(['remote-config'], data);
    },
  };
}

export const useAdminUpdateAppSettings = () => {
  const { invalidate } = useConfigInvalidator();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminUpdateAppSettings>[0]) => adminUpdateAppSettings(input),
    onSuccess: invalidate,
  });
};

export const useAdminUpdateThemeSettings = () => {
  const { invalidate } = useConfigInvalidator();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminUpdateThemeSettings>[0]) => adminUpdateThemeSettings(input),
    onSuccess: invalidate,
  });
};

export const useAdminSetFeatureFlag = () => {
  const { invalidate } = useConfigInvalidator();
  return useMutation({
    mutationFn: ({ key, enabled, description }: { key: string; enabled: boolean; description?: string | null }) =>
      adminSetFeatureFlag(key, enabled, description),
    onSuccess: invalidate,
  });
};

export const useAdminUpsertLegalPage = () => {
  const { invalidate } = useConfigInvalidator();
  return useMutation({
    mutationFn: (input: Parameters<typeof adminUpsertLegalPage>[0]) => adminUpsertLegalPage(input),
    onSuccess: invalidate,
  });
};

export const useAdminDeleteLegalPage = () => {
  const { invalidate } = useConfigInvalidator();
  return useMutation({
    mutationFn: (pageId: string) => adminDeleteLegalPage(pageId),
    onSuccess: invalidate,
  });
};

export type { AppSettings, FeatureFlag, LegalPage, ThemeSettings };
