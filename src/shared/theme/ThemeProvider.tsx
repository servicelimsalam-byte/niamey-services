import { createContext, useContext, useEffect, useMemo, type PropsWithChildren } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { useConfigStore } from '@/features/config/config.store';
import { alpha, colors as baseColors } from './tokens';

export interface ResolvedTheme {
  mode: 'light' | 'dark';
  primary: string;
  secondary: string;
  accent: string;
  success: string;
  danger: string;
  gradientStart: string;
  gradientEnd: string;
  background: string;
  surface: string;
  line: string;
  text: string;
  muted: string;
  canvas: string;
  ink: string;
}

function buildTheme(mode: 'light' | 'dark', cfg: { themeSettings: ReturnType<typeof useConfigStore.getState>['themeSettings'] }): ResolvedTheme {
  const t = cfg.themeSettings;
  const dark = mode === 'dark';
  if (dark) {
    return {
      mode,
      primary: t?.dark_primary ?? '#4D8DFF',
      secondary: t?.secondary_color ?? baseColors.info,
      accent: t?.dark_accent ?? '#F59E0B',
      success: t?.success_color ?? baseColors.success,
      danger: t?.danger_color ?? baseColors.danger,
      gradientStart: t?.gradient_start ?? baseColors.primary,
      gradientEnd: t?.gradient_end ?? '#7A5AF8',
      background: '#0B1220',
      surface: '#141D33',
      line: '#263049',
      text: '#F3F6FC',
      muted: '#9AA6C2',
      canvas: '#0B1220',
      ink: '#05080F',
    };
  }
  return {
    mode,
    primary: t?.primary_color ?? baseColors.primary,
    secondary: t?.secondary_color ?? baseColors.info,
    accent: t?.accent_color ?? baseColors.warning,
    success: t?.success_color ?? baseColors.success,
    danger: t?.danger_color ?? baseColors.danger,
    gradientStart: t?.gradient_start ?? baseColors.primary,
    gradientEnd: t?.gradient_end ?? '#7A5AF8',
    background: baseColors.canvas,
    surface: baseColors.surface,
    line: baseColors.line,
    text: baseColors.text,
    muted: baseColors.muted,
    canvas: baseColors.canvas,
    ink: baseColors.ink,
  };
}

const ThemeContext = createContext<ResolvedTheme>(buildTheme('light', { themeSettings: null }));

export function useAppTheme(): ResolvedTheme {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const system = useColorScheme();
  // Sélecteur stable : sélectionner directement la valeur (un sélecteur qui
  // retourne un objet neuf à chaque appel déclenche une boucle infinie de
  // re-rendu avec useSyncExternalStore).
  const themeSettings = useConfigStore((s) => s.themeSettings);
  const themeMode = themeSettings?.mode ?? 'system';

  const mode: 'light' | 'dark' =
    themeMode === 'light' || themeMode === 'dark'
      ? themeMode
      : system === 'dark'
        ? 'dark'
        : 'light';

  const theme = useMemo(() => buildTheme(mode, { themeSettings }), [mode, themeSettings]);

  useEffect(() => {
    Appearance.setColorScheme(mode);
  }, [mode]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export { alpha };
