import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { StatusPill } from '@/shared/ui/StatusPill';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import {
  useAdminCreatePayout,
  useAdminPayouts,
  useAdminProviders,
} from '@/features/admin/admin.hooks';
import { PAYOUT_STATUS_LABELS, PAYOUT_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime, formatXof, initials } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import type { PaymentMethod } from '@/infrastructure/supabase/types';
import { colors, spacing } from '@/shared/theme/tokens';

export default function AdminPayouts() {
  const payouts = useAdminPayouts();
  const providers = useAdminProviders();
  const create = useAdminCreatePayout();

  const [providerId, setProviderId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('airtel_money');
  const [error, setError] = useState('');

  const loading = payouts.isLoading || providers.isLoading;

  function submit() {
    setError('');
    const value = Number(amount.replace(/\s/g, ''));
    if (!providerId) {
      setError('Sélectionnez un prestataire.');
      return;
    }
    if (!amount.trim() || !Number.isFinite(value) || value <= 0) {
      setError('Saisissez un montant valide en F CFA.');
      return;
    }
    create.mutate(
      { providerId, amount: value, method },
      {
        onSuccess: () => {
          setProviderId('');
          setAmount('');
          Alert.alert('Versement créé', 'Le portefeuille du prestataire a été débité.');
        },
        onError: (e) => setError(getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Versements" subtitle="Débitez les portefeuilles des prestataires" />

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Nouveau versement</AppText>
        {providers.isLoading ? <LoadingView /> : null}
        {!providers.isLoading && providers.isError ? (
          <ErrorView error={providers.error} onRetry={providers.refetch} />
        ) : null}
        {!providers.isLoading && !providers.isError ? (
          <>
            <View style={styles.selectWrap}>
              <AppText variant="small" muted>Prestataire</AppText>
              <View style={styles.selectList}>
                {(providers.data ?? []).map((p) => {
                  const active = providerId === p.id;
                  return (
                    <Button
                      key={p.id}
                      title={p.profiles?.full_name ?? 'Prestataire'}
                      variant={active ? 'secondary' : 'ghost'}
                      onPress={() => setProviderId(active ? '' : p.id)}
                    />
                  );
                })}
              </View>
            </View>
            <Field
              label="Montant (F CFA)"
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="Ex. 10000"
              error={error}
              accessibilityLabel="Montant du versement"
            />
            <View style={styles.methodRow}>
              {(['airtel_money', 'moov_money', 'cash'] as PaymentMethod[]).map((m) => (
                <Button
                  key={m}
                  title={m === 'cash' ? 'Espèces' : m === 'airtel_money' ? 'Airtel' : 'Moov'}
                  variant={method === m ? 'secondary' : 'ghost'}
                  onPress={() => setMethod(m)}
                />
              ))}
            </View>
            <Button title="Créer le versement" icon="Landmark" loading={create.isPending} onPress={submit} />
          </>
        ) : null}
      </Card>

      <AppText variant="h3" style={{ fontWeight: '700' }}>Historique</AppText>
      {loading ? <LoadingView /> : null}
      {!loading && payouts.isError ? <ErrorView error={payouts.error} onRetry={payouts.refetch} /> : null}
      {!loading && !payouts.isError && (payouts.data ?? []).length === 0 ? (
        <EmptyState icon="Landmark" title="Aucun versement" />
      ) : null}

      {(payouts.data ?? []).map((p) => (
        <Card key={p.id} style={styles.rowCard}>
          <View style={styles.avatar}>
            <AppText variant="small" style={{ color: colors.surface, fontWeight: '800' }}>
              {initials(p.provider_profiles?.profiles?.full_name)}
            </AppText>
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>{formatXof(p.amount)}</AppText>
            <AppText variant="small" muted>{formatDateTime(p.created_at)}</AppText>
          </View>
          <StatusPill label={PAYOUT_STATUS_LABELS[p.status]} tone={PAYOUT_STATUS_TONES[p.status]} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  selectWrap: { gap: 6 },
  selectList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  methodRow: { flexDirection: 'row', gap: spacing.sm },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
