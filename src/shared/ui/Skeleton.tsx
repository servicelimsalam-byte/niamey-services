import { useEffect, useState } from 'react';
import { Animated, View, type DimensionValue, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '../theme/tokens';

export function Skeleton({
  width = '100%',
  height,
  radius: r = radius.sm,
  style,
}: {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const [opacity] = useState(() => new Animated.Value(0.35));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.85, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.35, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[{ width, height, borderRadius: r, backgroundColor: colors.line, opacity }, style]}
    />
  );
}

/** Squelette d'une liste de cartes — affiché pendant le chargement des listes. */
export function SkeletonList({
  count = 3,
  height = 84,
  radius: r = radius.lg,
}: {
  count?: number;
  height?: number;
  radius?: number;
}) {
  return (
    <View style={{ gap: spacing.md }}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} height={height} radius={r} />
      ))}
    </View>
  );
}
