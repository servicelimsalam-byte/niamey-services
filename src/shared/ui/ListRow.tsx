import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, radius, spacing } from '../theme/tokens';

export function ListRow({
  icon,
  label,
  subtitle,
  trailing,
  onPress,
  danger,
}: {
  icon?: IconName;
  label: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  danger?: boolean;
}) {
  const content = (
    <View style={styles.row}>
      {icon ? (
        <View style={[styles.iconWrap, danger && { backgroundColor: colors.dangerSoft }]}>
          <Icon name={icon} size={20} color={danger ? colors.danger : colors.primary} />
        </View>
      ) : null}
      <View style={styles.texts}>
        <AppText
          variant="body"
          weight="600"
          style={{ color: danger ? colors.danger : colors.text }}
          numberOfLines={1}
        >
          {label}
        </AppText>
        {subtitle ? (
          <AppText variant="small" muted numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ?? (onPress ? <Icon name="ChevronRight" size={18} color={colors.muted} /> : null)}
    </View>
  );

  if (!onPress) return <View style={styles.wrap}>{content}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.wrap, pressed && { opacity: 0.7, transform: [{ scale: 0.99 }] }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, gap: 2 },
});
