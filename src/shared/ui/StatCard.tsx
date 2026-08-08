import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, radius, spacing } from '../theme/tokens';

type StatTone = 'primary' | 'success' | 'warning' | 'danger';

const TONES: Record<StatTone, { fg: string; soft: string }> = {
  primary: { fg: colors.primary, soft: colors.primarySoft },
  success: { fg: colors.success, soft: colors.successSoft },
  warning: { fg: colors.warning, soft: colors.warningSoft },
  danger: { fg: colors.danger, soft: colors.dangerSoft },
};

export function StatCard({
  label,
  value,
  icon,
  tone = 'primary',
  onPress,
}: {
  label: string;
  value: string;
  icon: IconName;
  tone?: StatTone;
  onPress?: () => void;
}) {
  const t = TONES[tone];
  const body = (
    <View style={styles.card}>
      <View style={[styles.iconWrap, { backgroundColor: t.soft }]}>
        <Icon name={icon} size={18} color={t.fg} />
      </View>
      <AppText variant="body" weight="800" numberOfLines={1}>
        {value}
      </AppText>
      <AppText variant="caption" muted numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );

  if (!onPress) return body;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} : ${value}`}
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
