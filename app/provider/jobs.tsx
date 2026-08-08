import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { StatusPill } from '@/shared/ui/StatusPill';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import {
  useOpenRequests,
  useMyOffers,
  useCreateOffer,
  useWithdrawOffer,
} from '@/features/missions/mission.hooks';
import { OFFER_STATUS_LABELS, OFFER_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime, formatXof } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

export default function ProviderJobs() {
  const open = useOpenRequests();
  const offers = useMyOffers();
  const create = useCreateOffer();
  const withdraw = useWithdrawOffer();

  const [offerFor, setOfferFor] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function openForm(requestId: string) {
    setOfferFor(requestId);
    setPrice('');
    setMessage('');
    setError('');
  }

  function submitOffer(requestId: string) {
    setError('');
    const amount = Number(price.replace(/\s/g, ''));
    if (!price.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError('Saisissez un prix valide en F CFA.');
      return;
    }
    create.mutate(
      { request_id: requestId, price: amount, message: message.trim() || null },
      {
        onSuccess: () => {
          setOfferFor(null);
          Alert.alert('Offre envoyée', 'Le client pourra accepter votre proposition.');
        },
        onError: (e) => setError(getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Missions disponibles" subtitle="Demandes ouvertes près de vous" />

      <AppText variant="h3" style={{ fontWeight: '700' }}>Demandes ouvertes</AppText>
      {open.isLoading ? <LoadingView /> : null}
      {open.isError ? <ErrorView error={open.error} onRetry={open.refetch} /> : null}
      {!open.isLoading && !open.isError && (open.data ?? []).length === 0 ? (
        <EmptyState
          icon="ClipboardList"
          title="Aucune demande ouverte"
          subtitle="Les nouvelles demandes apparaîtront ici en temps réel."
        />
      ) : null}

      {(open.data ?? []).map((r) => {
        const expanding = offerFor === r.id;
        return (
          <Card key={r.id} style={{ gap: spacing.md }}>
            <View style={styles.requestTop}>
              <View style={styles.requestIcon}>
                <Icon name="MapPin" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {r.services?.name ?? 'Service'}
                </AppText>
                <AppText variant="small" muted numberOfLines={1}>{r.pickup_address}</AppText>
                <AppText variant="caption" muted>{formatDateTime(r.created_at)}</AppText>
              </View>
            </View>
            {r.notes ? <AppText variant="small" muted numberOfLines={2}>{r.notes}</AppText> : null}
            {!expanding ? (
              <Button title="Faire une offre" icon="HandCoins" onPress={() => openForm(r.id)} />
            ) : (
              <View style={{ gap: spacing.sm }}>
                <Field
                  label="Prix (F CFA)"
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="numeric"
                  placeholder="Ex. 2500"
                  error={error}
                  accessibilityLabel="Prix proposé"
                />
                <Field
                  label="Message (optionnel)"
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  placeholder="Votre disponibilité, votre véhicule…"
                  accessibilityLabel="Message"
                />
                <View style={styles.formActions}>
                  <Button title="Annuler" variant="ghost" onPress={() => setOfferFor(null)} />
                  <Button
                    title="Envoyer l'offre"
                    icon="Send"
                    loading={create.isPending}
                    onPress={() => submitOffer(r.id)}
                  />
                </View>
              </View>
            )}
          </Card>
        );
      })}

      <AppText variant="h3" style={{ fontWeight: '700' }}>Mes offres</AppText>
      {(offers.data ?? []).length === 0 ? (
        <EmptyState
          icon="HandCoins"
          title="Aucune offre"
          subtitle="Les offres que vous envoyez apparaîtront ici."
        />
      ) : null}
      {(offers.data ?? []).map((o) => (
        <Card key={o.id} style={styles.offerCard}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
              {o.service_requests?.services?.name ?? 'Demande'}
            </AppText>
            <AppText variant="small" muted numberOfLines={1}>
              {o.service_requests?.pickup_address}
            </AppText>
          </View>
          {o.price !== null && o.price !== undefined ? (
            <AppText variant="body" style={{ fontWeight: '800', color: colors.primary }}>
              {formatXof(o.price)}
            </AppText>
          ) : null}
          <StatusPill label={OFFER_STATUS_LABELS[o.status]} tone={OFFER_STATUS_TONES[o.status]} />
          {o.status === 'pending' ? (
            <Button
              title="Retirer"
              variant="ghost"
              loading={withdraw.isPending}
              onPress={() => withdraw.mutate(o.id)}
            />
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  requestTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  requestIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  formActions: { flexDirection: 'row', gap: spacing.sm },
  offerCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
