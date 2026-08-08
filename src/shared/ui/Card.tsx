import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, radius, shadows, spacing } from '../theme/tokens';

export type CardVariant = 'outline' | 'elevated' | 'flat';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export function Card({
  variant = 'outline',
  padding = 'lg',
  children,
  style,
  ...props
}: ViewProps & { variant?: CardVariant; padding?: CardPadding }) {
  const pad = { none: 0, sm: spacing.sm, md: spacing.md, lg: spacing.lg }[padding];
  const vStyle = { outline: styles.outline, elevated: styles.elevated, flat: styles.flat }[variant];
  return (
    <View {...props} style={[vStyle, { padding: pad }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  outline: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  elevated: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  flat: { backgroundColor: 'transparent', borderRadius: radius.lg },
});
