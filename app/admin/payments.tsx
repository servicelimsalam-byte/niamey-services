import { Alert, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { StatusPill } from '@/shared/ui/StatusPill';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useAdminPayments, useAdminRefundPayment } from '@/features/admin/admin.hooks';
import { PAYMENT_STATUS_LABELS, PAYMENT_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime, formatXof } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

export default function AdminPayments() {
  const { data, isLoading, isError, error, refetch } = useAdminPayments();
  const refund = useAdminRefundPayment();

  function onRefund(id: string) {
    Alert.alert('Rembourser le paiement', 'Cette action est tracée dans le journal d’audit.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Rembourser',
        style: 'destructive',
        onPress: () => refund.mutate({ paymentId: id }, { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) }),
      },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title="Paiements" subtitle="Transactions de la plateforme" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState icon="CreditCard" title="Aucun paiement" />
      ) : null}

      {(data ?? []).map((p) => (
        <Card key={p.id} style={{ gap: spacing.sm }}>
          <View style={styles.top}>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                {p.service_requests?.pickup_address ?? 'Paiement mission'}
              </AppText>
              <AppText variant="small" muted>
                {p.profiles?.full_name ?? 'Client'} · {formatDateTime(p.created_at)}
              </AppText>
            </View>
            <AppText variant="h3" style={{ fontWeight: '800' }}>{formatXof(p.amount)}</AppText>
          </View>
          <View style={styles.bottom}>
            <View style={styles.pillRow}>
              <StatusPill label={PAYMENT_STATUS_LABELS[p.status]} tone={PAYMENT_STATUS_TONES[p.status]} />
              <AppText variant="caption" muted>
                {p.method === 'cash' ? 'Espèces' : p.method === 'airtel_money' ? 'Airtel Money' : 'Moov Money'}
              </AppText>
            </View>
            {p.status === 'paid' || p.status === 'authorized' ? (
              <Button
                title="Rembourser"
                variant="ghost"
                loading={refund.isPending}
                onPress={() => onRefund(p.id)}
              />
            ) : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
  },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
