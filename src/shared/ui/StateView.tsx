import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Button } from './Button';
import { colors, spacing } from '../theme/tokens';
import { getErrorMessage } from '../lib/errors';

export function LoadingView({ label = 'Chargement…' }: { label?: string }) {
  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.primary} />
      <AppText variant="small" muted>{label}</AppText>
    </View>
  );
}

export function ErrorView({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.wrap}>
      <AppText variant="h3" style={{ textAlign: 'center', fontWeight: '700' }}>
        Oups, une erreur est survenue
      </AppText>
      <AppText variant="small" muted style={{ textAlign: 'center' }}>
        {getErrorMessage(error)}
      </AppText>
      {onRetry ? <Button title="Réessayer" icon="RefreshCw" onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xxxl },
});
