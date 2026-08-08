// ============================================================================
// Design tokens centralisés — Niamey Services
// Source unique de vérité : couleurs, espacements, rayons, typographie,
// ombres et tailles d'icônes. Aucun hard-code visuel dans les écrans.
// ============================================================================

export const colors = {
  // Neutres
  ink: '#0B1220',
  text: '#172033',
  muted: '#667085',
  line: '#E4E7EC',
  surface: '#FFFFFF',
  canvas: '#F6F8FB',
  white: '#FFFFFF',

  // Marque
  primary: '#0B5FFF',
  primaryDark: '#0848C7',
  primarySoft: '#EAF1FF',

  // Sémantique
  success: '#087443',
  successSoft: '#E6F6EE',
  warning: '#B54708',
  warningSoft: '#FEF3E7',
  danger: '#B42318',
  dangerSoft: '#FDEBEA',
  info: '#175CD3',
  infoSoft: '#E9F0FE',

  overlay: 'rgba(11,18,32,0.55)',
} as const;

export const spacing = {
  xs2: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  lg2: 20,
  xl: 24,
  xxl: 28,
  xxxl: 36,
  huge: 44,
} as const;

export const radius = {
  none: 0,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 28,
  pill: 999,
} as const;

export const typography = {
  display: 34,
  title: 28,
  h2: 22,
  h3: 18,
  body: 16,
  label: 14,
  small: 13,
  caption: 11,
} as const;

export const lineHeights = {
  display: 42,
  title: 34,
  h2: 28,
  h3: 24,
  body: 22,
  label: 20,
  small: 18,
  caption: 15,
} as const;

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
} as const;

export const letterSpacing = {
  normal: 0,
  label: 0.2,
  caption: 0.3,
} as const;

export const iconSizes = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
} as const;

export const avatarPalette = [
  colors.primary,
  colors.info,
  colors.success,
  '#7A5AF8',
  '#C026D3',
  '#DB2777',
  '#D97706',
  '#0E7490',
] as const;

export const shadows = {
  card: {
    shadowColor: '#0B1220',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  pop: {
    shadowColor: '#0B1220',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 6,
  },
} as const;

/** Applique un canal alpha (0–1) à une couleur hex et retourne un rgba. */
export function alpha(hex: string, pct: number): string {
  const h = hex.replace('#', '');
  const v = parseInt(h, 16);
  const r = (v >> 16) & 255;
  const g = (v >> 8) & 255;
  const b = v & 255;
  return `rgba(${r},${g},${b},${pct})`;
}
