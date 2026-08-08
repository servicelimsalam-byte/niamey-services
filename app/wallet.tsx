import { StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { StatusPill } from '@/shared/ui/StatusPill';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useWallet, useTransactions, useMyPayouts } from '@/features/wallet/wallet.hooks';
import { useProfile } from '@/features/auth/auth.hooks';
import { PAYOUT_STATUS_LABELS, PAYOUT_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime, formatXof } from '@/shared/lib/format';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function Wallet() {
  const { profile } = useProfile();
  const wallet = useWallet();
  const transactions = useTransactions();
  const payouts = useMyPayouts();
  const loading = wallet.isLoading || transactions.isLoading;
  const error = wallet.error ?? transactions.error;
  const isProvider = profile?.role === 'provider';

  return (
    <Screen>
      <ScreenHeader title="Portefeuille" subtitle={isProvider ? 'Vos revenus de prestataire' : 'Votre solde'} />

      <View style={styles.balanceCard}>
        <AppText variant="small" style={{ color: colors.surface + 'B3', fontWeight: '600' }}>
          Solde disponible
        </AppText>
        <AppText variant="title" style={{ color: colors.surface, fontWeight: '800', fontSize: 34 }}>
          {formatXof(wallet.data?.balance ?? 0)}
        </AppText>
        <View style={styles.currencyChip}>
          <AppText variant="caption" style={{ color: colors.surface, fontWeight: '700' }}>
            {wallet.data?.currency ?? 'XOF'} · Franc CFA
          </AppText>
        </View>
      </View>

      {loading ? <LoadingView /> : null}
      {!loading && error ? <ErrorView error={error} onRetry={() => { wallet.refetch(); transactions.refetch(); }} /> : null}

      {isProvider ? (
        <>
          <AppText variant="h3" style={{ fontWeight: '700' }}>Versements</AppText>
          {(payouts.data ?? []).length === 0 ? (
            <EmptyState
              icon="Landmark"
              title="Aucun versement"
              subtitle="Les versements initiés par l'administration apparaîtront ici."
            />
          ) : null}
          {(payouts.data ?? []).map((p) => (
            <Card key={p.id} style={styles.rowCard}>
              <View style={{ flex: 1 }}>
                <AppText variant="body" style={{ fontWeight: '700' }}>{formatXof(p.amount)}</AppText>
                <AppText variant="small" muted>{formatDateTime(p.created_at)}</AppText>
              </View>
              <StatusPill label={PAYOUT_STATUS_LABELS[p.status]} tone={PAYOUT_STATUS_TONES[p.status]} />
            </Card>
          ))}
        </>
      ) : null}

      <AppText variant="h3" style={{ fontWeight: '700' }}>Transactions</AppText>
      {(transactions.data ?? []).length === 0 ? (
        <EmptyState
          icon="ReceiptText"
          title="Aucune transaction"
          subtitle="Vos mouvements (crédits et débits) apparaîtront ici."
        />
      ) : null}
      {(transactions.data ?? []).map((t) => (
        <Card key={t.id} style={styles.rowCard}>
          <View
            style={[
              styles.txIcon,
              { backgroundColor: (t.type === 'credit' ? colors.success : colors.danger) + '14' },
            ]}
          >
            <Icon
              name={t.type === 'credit' ? 'ArrowDownLeft' : 'ArrowUpRight'}
              size={18}
              color={t.type === 'credit' ? colors.success : colors.danger}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
              {t.description ?? t.reference_type}
            </AppText>
            <AppText variant="small" muted>{formatDateTime(t.created_at)}</AppText>
          </View>
          <AppText
            variant="body"
            style={{ fontWeight: '800', color: t.type === 'credit' ? colors.success : colors.danger }}
          >
            {t.type === 'credit' ? '+' : '−'} {formatXof(t.amount)}
          </AppText>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  balanceCard: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.xs,
  },
  currencyChip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface + '1F',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    marginTop: spacing.xs,
  },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
