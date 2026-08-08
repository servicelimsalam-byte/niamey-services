import { StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { StatusPill } from '@/shared/ui/StatusPill';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useMyPayments } from '@/features/payments/payment.hooks';
import { PAYMENT_STATUS_LABELS, PAYMENT_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime, formatXof } from '@/shared/lib/format';
import { colors, spacing } from '@/shared/theme/tokens';

const METHODS: { id: string; label: string; icon: IconName; note: string }[] = [
  { id: 'cash', label: 'Espèces', icon: 'Banknote', note: 'Paiement à la livraison' },
  { id: 'airtel_money', label: 'Airtel Money', icon: 'Smartphone', note: 'Paiement mobile' },
  { id: 'moov_money', label: 'Moov Money', icon: 'Smartphone', note: 'Paiement mobile' },
];

export default function Payments() {
  const { data, isLoading, isError, error, refetch } = useMyPayments();

  return (
    <Screen>
      <ScreenHeader title="Paiements" subtitle="Moyens acceptés et historique" />

      <AppText variant="h3" style={{ fontWeight: '700' }}>Moyens de paiement</AppText>
      {METHODS.map((m) => (
        <Card key={m.id} style={styles.methodCard}>
          <View style={styles.methodIcon}>
            <Icon name={m.icon} size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>{m.label}</AppText>
            <AppText variant="small" muted>{m.note}</AppText>
          </View>
          <Icon name="CheckCircle" size={20} color={colors.success} />
        </Card>
      ))}

      <AppText variant="h3" style={{ fontWeight: '700' }}>Historique</AppText>
      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState
          icon="ReceiptText"
          title="Aucun paiement"
          subtitle="Vos paiements apparaîtront ici dès la première mission."
        />
      ) : null}

      {(data ?? []).map((p) => (
        <Card key={p.id} style={styles.paymentCard}>
          <View style={styles.paymentTop}>
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {p.service_requests?.pickup_address ?? 'Paiement mission'}
              </AppText>
              <AppText variant="small" muted>{formatDateTime(p.created_at)}</AppText>
            </View>
            <AppText variant="h3" style={{ fontWeight: '800' }}>{formatXof(p.amount)}</AppText>
          </View>
          <View style={styles.paymentBottom}>
            <StatusPill label={PAYMENT_STATUS_LABELS[p.status]} tone={PAYMENT_STATUS_TONES[p.status]} />
            <AppText variant="caption" muted>
              {p.method === 'cash' ? 'Espèces' : p.method === 'airtel_money' ? 'Airtel Money' : 'Moov Money'}
            </AppText>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  methodCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  methodIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentCard: { gap: spacing.sm },
  paymentTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  paymentBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
  },
});
