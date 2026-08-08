import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { colors } from '../theme/tokens';

export function RatingStars({
  value,
  onSelect,
  size = 28,
}: {
  value: number;
  onSelect?: (n: number) => void;
  size?: number;
}) {
  return (
    <View
      accessibilityRole={onSelect ? 'radiogroup' : 'image'}
      accessibilityLabel={`Note ${value} sur 5`}
      style={styles.row}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const active = n <= value;
        const star = (
          <Icon
            name="Star"
            size={size}
            color={active ? colors.warning : colors.line}
            fill={active ? colors.warning : 'transparent'}
          />
        );
        if (!onSelect) return <View key={n}>{star}</View>;
        return (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${n} étoile${n > 1 ? 's' : ''}`}
            onPress={() => onSelect(n)}
            hitSlop={8}
          >
            {star}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, alignItems: 'center' },
});
