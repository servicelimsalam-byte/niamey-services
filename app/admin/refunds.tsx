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
import { spacing } from '@/shared/theme/tokens';

export default function AdminRefunds() {
  const { data, isLoading, isError, error, refetch } = useAdminPayments();
  const refund = useAdminRefundPayment();

  const refundable = (data ?? []).filter((p) => p.status === 'paid' || p.status === 'authorized');
  const refunded = (data ?? []).filter((p) => p.status === 'refunded');

  function onRefund(id: string) {
    Alert.alert('Rembourser', 'Le paiement sera marqué remboursé et l’action tracée.', [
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
      <ScreenHeader title="Remboursements" subtitle="Gestion des remboursements" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}

      <AppText variant="h3" style={{ fontWeight: '700' }}>Remboursables ({refundable.length})</AppText>
      {!isLoading && refundable.length === 0 ? (
        <EmptyState icon="ReceiptText" title="Aucun paiement remboursable" />
      ) : null}
      {refundable.map((p) => (
        <Card key={p.id} style={styles.rowCard}>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>{formatXof(p.amount)}</AppText>
            <AppText variant="small" muted>{formatDateTime(p.created_at)}</AppText>
          </View>
          <StatusPill label={PAYMENT_STATUS_LABELS[p.status]} tone={PAYMENT_STATUS_TONES[p.status]} />
          <Button title="Rembourser" variant="ghost" loading={refund.isPending} onPress={() => onRefund(p.id)} />
        </Card>
      ))}

      <AppText variant="h3" style={{ fontWeight: '700' }}>Historique ({refunded.length})</AppText>
      {refunded.map((p) => (
        <Card key={p.id} style={styles.rowCard}>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>{formatXof(p.amount)}</AppText>
            <AppText variant="small" muted>{formatDateTime(p.paid_at ?? p.created_at)}</AppText>
          </View>
          <StatusPill label={PAYMENT_STATUS_LABELS[p.status]} tone={PAYMENT_STATUS_TONES[p.status]} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
