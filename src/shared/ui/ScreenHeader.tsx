import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { colors, spacing } from '../theme/tokens';

export function ScreenHeader({
  title,
  subtitle,
  right,
  showBack = true,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  showBack?: boolean;
}) {
  const router = useRouter();
  return (
    <View style={styles.row}>
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          hitSlop={10}
          style={({ pressed }) => [styles.back, pressed && { opacity: 0.6, transform: [{ scale: 0.96 }] }]}
        >
          <Icon name="ChevronLeft" size={22} color={colors.text} />
        </Pressable>
      ) : null}
      <View style={styles.texts}>
        <AppText variant="h3" weight="700" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="small" muted numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ?? <View style={styles.rightSpacer} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  texts: { flex: 1, gap: 1 },
  rightSpacer: { width: 40 },
});
