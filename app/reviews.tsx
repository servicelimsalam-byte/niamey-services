import { StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useMyReviews } from '@/features/reviews/review.hooks';
import { formatDateTime } from '@/shared/lib/format';
import { colors, spacing } from '@/shared/theme/tokens';

export default function Reviews() {
  const { data, isLoading, isError, error, refetch } = useMyReviews();

  return (
    <Screen>
      <ScreenHeader title="Mes avis" subtitle="Vos évaluations de prestations" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState
          icon="Star"
          title="Aucun avis"
          subtitle="Vous pourrez noter vos prestataires après chaque mission terminée."
        />
      ) : null}

      {(data ?? []).map((r) => (
        <Card key={r.id} style={{ gap: spacing.sm }}>
          <View style={styles.top}>
            <AppText variant="body" style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
              {r.missions?.service_requests?.services?.name ?? 'Mission'}
            </AppText>
            <View style={styles.stars} accessibilityLabel={`Note ${r.rating} sur 5`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Icon key={n} name="Star" size={14} color={n <= r.rating ? colors.warning : colors.line} />
              ))}
            </View>
          </View>
          {r.comment ? <AppText variant="small" muted>{r.comment}</AppText> : null}
          <AppText variant="caption" muted>{formatDateTime(r.created_at)}</AppText>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stars: { flexDirection: 'row', gap: 2 },
});
