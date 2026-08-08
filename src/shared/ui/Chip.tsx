import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, radius, spacing } from '../theme/tokens';

export function Chip({
  label,
  icon,
  selected = false,
  onPress,
}: {
  label: string;
  icon?: IconName;
  selected?: boolean;
  onPress?: () => void;
}) {
  const body = (
    <View style={[styles.chip, selected && styles.chipSelected]}>
      {icon ? (
        <Icon name={icon} size={15} color={selected ? colors.surface : colors.primary} />
      ) : null}
      <AppText
        variant="label"
        weight="600"
        numberOfLines={1}
        style={{ color: selected ? colors.surface : colors.text }}
      >
        {label}
      </AppText>
      {selected ? <Icon name="Check" size={14} color={colors.surface} /> : null}
    </View>
  );

  if (!onPress) return body;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
});
