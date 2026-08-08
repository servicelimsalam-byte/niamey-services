import { Alert, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { StatusPill } from '@/shared/ui/StatusPill';
import { Avatar } from '@/shared/ui/Avatar';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useRequest } from '@/features/request/request.hooks';
import { useAcceptOffer } from '@/features/missions/mission.hooks';
import { useOffersForRequest } from '@/features/missions/offer.hooks';
import { useMatchedProviders } from '@/features/matching/matching.hooks';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime, formatXof, timeAgo } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const requestQuery = useRequest(id);
  const offersQuery = useOffersForRequest(id);
  const matched = useMatchedProviders(id);
  const accept = useAcceptOffer();

  if (requestQuery.isLoading) {
    return (
      <Screen>
        <ScreenHeader title="Demande" />
        <LoadingView />
      </Screen>
    );
  }
  if (requestQuery.isError || !requestQuery.data) {
    return (
      <Screen>
        <ScreenHeader title="Demande" />
        <ErrorView error={requestQuery.error} onRetry={requestQuery.refetch} />
      </Screen>
    );
  }

  const request = requestQuery.data;
  const offers = offersQuery.data ?? [];
  const open = request.status === 'submitted' || request.status === 'quoted';

  function onAccept(offerId: string) {
    Alert.alert('Accepter l’offre', 'Cette mission sera affectée au prestataire.', [
      { text: 'Retour', style: 'cancel' },
      {
        text: 'Accepter',
        onPress: () =>
          accept.mutate(offerId, {
            onSuccess: (missionId) => {
              if (missionId) router.replace({ pathname: '/mission/[id]', params: { id: missionId } });
            },
            onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
          }),
      },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title="Demande" />

      <View style={styles.statusCard}>
        <View style={styles.statusRow}>
          <AppText variant="h3" weight="800" style={{ color: colors.surface, flex: 1 }}>
            {request.services?.name ?? 'Service'}
          </AppText>
          <StatusPill label={REQUEST_STATUS_LABELS[request.status]} tone={REQUEST_STATUS_TONES[request.status]} />
        </View>
        <AppText variant="caption" style={{ color: alpha(colors.surface, 0.7) }}>
          Créée le {formatDateTime(request.created_at)}
        </AppText>
      </View>

      <Card>
        <View style={styles.routeItem}>
          <View style={[styles.dot, { backgroundColor: colors.success }]} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" muted>
              Départ
            </AppText>
            <AppText variant="body" weight="700">
              {request.pickup_address}
            </AppText>
          </View>
        </View>
        <View style={styles.routeLine} />
        <View style={styles.routeItem}>
          <View style={[styles.dot, { backgroundColor: colors.danger }]} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" muted>
              Destination
            </AppText>
            <AppText variant="body" weight="700">
              {request.dropoff_address ?? 'Sans destination'}
            </AppText>
          </View>
        </View>
        {request.notes ? (
          <AppText variant="small" muted style={{ marginTop: spacing.md }}>
            {request.notes}
          </AppText>
        ) : null}
      </Card>

      {open ? (
        <>
          <AppText variant="h3" weight="700">Prestataires disponibles</AppText>
          <AppText variant="small" muted>
            Prestataires vérifiés pouvant prendre en charge votre demande.
          </AppText>
          {matched.isLoading ? <LoadingView /> : null}
          {matched.isError ? <ErrorView error={matched.error} onRetry={matched.refetch} /> : null}
          {!matched.isLoading && !matched.isError && (matched.data ?? []).length === 0 ? (
            <EmptyState
              icon="Users"
              title="Aucun prestataire disponible"
              subtitle="Revenez plus tard : les prestataires vérifiés apparaîtront ici."
            />
          ) : null}
          {(matched.data ?? []).map((p) => (
            <Card key={p.provider_id} style={styles.providerCard}>
              <Avatar name={p.full_name} size={42} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="body" weight="700">{p.full_name}</AppText>
                <AppText variant="caption" muted numberOfLines={1}>
                  {p.vehicle_type ?? 'Prestataire'} · {p.service_radius_km ? `${p.service_radius_km} km` : 'Rayon variable'}
                </AppText>
              </View>
              <View style={styles.ratingBadge}>
                <Icon name="Star" size={13} color={colors.warning} />
                <AppText variant="caption" weight="800">{p.rating.toFixed(1)}</AppText>
              </View>
            </Card>
          ))}
        </>
      ) : null}

      {offersQuery.isLoading ? <LoadingView /> : null}
      {offersQuery.isError ? <ErrorView error={offersQuery.error} onRetry={offersQuery.refetch} /> : null}

      <AppText variant="h3" weight="700">
        Offres reçues ({offers.length})
      </AppText>
      {!offersQuery.isLoading && offers.length === 0 ? (
        <EmptyState
          icon="HandCoins"
          title="Aucune offre pour l'instant"
          subtitle="Les prestataires peuvent proposer leur prix. Vous serez notifié dès qu'une offre arrive."
        />
      ) : null}

      {offers.map((offer) => (
        <Card key={offer.id} style={styles.offerCard}>
          <View style={styles.offerTop}>
            <Avatar name={offer.provider_profiles?.profiles?.full_name} size={44} />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" weight="700">
                {offer.provider_profiles?.profiles?.full_name ?? 'Prestataire'}
              </AppText>
              <AppText variant="caption" muted>
                Proposée {timeAgo(offer.created_at)}
              </AppText>
            </View>
            {offer.price !== null && offer.price !== undefined ? (
              <View style={styles.priceBadge}>
                <AppText variant="h3" weight="800" style={{ color: colors.primary }}>
                  {formatXof(offer.price)}
                </AppText>
              </View>
            ) : null}
          </View>
          {offer.message ? (
            <View style={styles.messageBox}>
              <AppText variant="small" muted>
                « {offer.message} »
              </AppText>
            </View>
          ) : null}
          {offer.status === 'pending' && open ? (
            <Button
              title="Accepter cette offre"
              icon="Check"
              loading={accept.isPending}
              onPress={() => onAccept(offer.id)}
            />
          ) : (
            <View style={styles.offerNote}>
              <Icon name="Info" size={15} color={colors.muted} />
              <AppText variant="caption" muted>
                Offre {offer.status === 'accepted' ? 'acceptée' : offer.status === 'declined' ? 'déclinée' : 'retirée'}
              </AppText>
            </View>
          )}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusCard: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  routeItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 2 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  routeLine: { width: 2, height: 16, backgroundColor: colors.line, marginLeft: 5 },
  offerCard: { gap: spacing.md },
  offerTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  priceBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  messageBox: {
    backgroundColor: colors.canvas,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  offerNote: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  providerCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
});
