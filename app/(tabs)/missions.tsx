import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { StatusPill } from '@/shared/ui/StatusPill';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { useRequests, useCancelRequest } from '@/features/request/request.hooks';
import { useMyMissions } from '@/features/missions/mission.hooks';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime, timeAgo } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const CANCELLABLE: readonly string[] = ['submitted', 'quoted', 'accepted'];

export default function MissionsScreen() {
  const router = useRouter();
  const requests = useRequests();
  const missions = useMyMissions();
  const cancel = useCancelRequest();
  const loading = requests.isLoading || missions.isLoading;
  const error = requests.error ?? missions.error;

  const activeMissions = (missions.data ?? []).filter((m) =>
    ['assigned', 'in_progress'].includes(m.status),
  );

  function onCancel(requestId: string) {
    Alert.alert('Annuler la demande', 'Voulez-vous vraiment annuler cette demande ?', [
      { text: 'Garder', style: 'cancel' },
      {
        text: 'Annuler la demande',
        style: 'destructive',
        onPress: () =>
          cancel.mutate(requestId, {
            onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
          }),
      },
    ]);
  }

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <AppText variant="title">Mes missions</AppText>
        <AppText muted>Consultez vos demandes et leur état en temps réel.</AppText>
      </View>

      <Button
        title="Nouvelle demande"
        icon="Plus"
        onPress={() => router.push('/request/new')}
      />

      {loading ? <SkeletonList count={4} height={96} radius={radius.lg} /> : null}
      {!loading && error ? <ErrorView error={error} onRetry={() => { requests.refetch(); missions.refetch(); }} /> : null}

      {!loading && !error ? (
        <>
          {activeMissions.length > 0 ? (
            <View style={styles.section}>
              <SectionHeader title="Missions actives" />
              {activeMissions.map((m) => (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Mission ${m.status}`}
                  onPress={() =>
                    router.push({ pathname: '/mission/[id]', params: { id: m.id } })
                  }
                  style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.99 }] }]}
                >
                  <Card style={styles.missionCard}>
                    <View style={styles.missionTop}>
                      <View style={styles.liveIcon}>
                        <Icon name="Radio" size={18} color={colors.success} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText variant="body" weight="700" numberOfLines={1}>
                          {m.service_requests?.services?.name ?? 'Mission'}
                        </AppText>
                        <AppText variant="small" muted numberOfLines={1}>
                          {m.service_requests?.pickup_address}
                        </AppText>
                      </View>
                      <StatusPill
                        label={REQUEST_STATUS_LABELS[m.status]}
                        tone={REQUEST_STATUS_TONES[m.status]}
                      />
                    </View>
                    <View style={styles.cardBottom}>
                      <AppText variant="caption" muted>
                        {timeAgo(m.created_at)}
                      </AppText>
                      <AppText variant="label" weight="700" style={{ color: colors.primary }}>
                        Suivre
                      </AppText>
                    </View>
                  </Card>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionHeader title="Mes demandes" />
            {requests.data?.length === 0 && activeMissions.length === 0 ? (
              <EmptyState
                icon="ClipboardList"
                title="Aucune demande"
                subtitle="Créez votre première demande de service en quelques secondes."
                actionLabel="Demander un service"
                onAction={() => router.push('/request/new')}
              />
            ) : null}
            {(requests.data ?? []).map((r) => (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                accessibilityLabel={`Demande ${r.services?.name ?? 'service'}`}
                onPress={() => router.push({ pathname: '/request/[id]', params: { id: r.id } })}
                style={({ pressed }) => [pressed && { opacity: 0.7, transform: [{ scale: 0.99 }] }]}
              >
                <Card style={styles.requestCard}>
                  <View style={styles.requestTop}>
                    <View style={styles.requestIcon}>
                      <Icon name={statusIcon(r.status)} size={20} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText variant="body" weight="700" numberOfLines={1}>
                        {r.services?.name ?? 'Service'}
                      </AppText>
                      <AppText variant="small" muted numberOfLines={1}>
                        {r.pickup_address}
                        {r.dropoff_address ? ` vers ${r.dropoff_address}` : ''}
                      </AppText>
                    </View>
                    <StatusPill
                      label={REQUEST_STATUS_LABELS[r.status]}
                      tone={REQUEST_STATUS_TONES[r.status]}
                    />
                  </View>
                  <View style={styles.cardBottom}>
                    <AppText variant="caption" muted>
                      {formatDateTime(r.created_at)}
                    </AppText>
                    <View style={styles.requestActions}>
                      {CANCELLABLE.includes(r.status) ? (
                        <Button
                          title="Annuler"
                          variant="ghost"
                          size="sm"
                          loading={cancel.isPending}
                          onPress={() => onCancel(r.id)}
                        />
                      ) : null}
                      <Icon name="ChevronRight" size={18} color={colors.muted} />
                    </View>
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

function statusIcon(status: string): IconName {
  switch (status) {
    case 'completed':
      return 'CircleCheck';
    case 'cancelled':
      return 'Ban';
    case 'in_progress':
    case 'assigned':
      return 'Radio';
    case 'submitted':
      return 'Clock';
    default:
      return 'FileText';
  }
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  missionCard: { gap: spacing.sm },
  missionTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
  },
  liveIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestCard: { gap: spacing.sm },
  requestTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  requestIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
