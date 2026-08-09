import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Avatar } from '@/shared/ui/Avatar';
import { StatusPill } from '@/shared/ui/StatusPill';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { StatCard } from '@/shared/ui/StatCard';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { useProviderProfile, useApplyProvider, useSetAvailability } from '@/features/providers/provider.hooks';
import { useProviderStats } from '@/features/analytics/analytics.hooks';
import { PROVIDER_STATUS_LABELS, PROVIDER_STATUS_TONES } from '@/shared/lib/status';
import { getErrorMessage } from '@/shared/lib/errors';
import { formatXof } from '@/shared/lib/format';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

const ACTIONS: { href: Href; label: string; subtitle: string; icon: IconName }[] = [
  { href: '/provider/jobs', label: 'Missions', subtitle: 'Demandes et offres', icon: 'ClipboardList' },
  { href: '/provider/earnings', label: 'Revenus', subtitle: 'Portefeuille', icon: 'WalletCards' },
  { href: '/provider/availability', label: 'Planning', subtitle: 'Votre disponibilité', icon: 'CalendarClock' },
  { href: '/provider/profile', label: 'Profil', subtitle: 'Statistiques', icon: 'UserRound' },
];

export default function ProviderHome() {
  const router = useRouter();
  const providerQuery = useProviderProfile();
  const statsQuery = useProviderStats();
  const apply = useApplyProvider();
  const availability = useSetAvailability();

  if (providerQuery.isLoading) {
    return (
      <Screen>
        <AppText variant="title">Espace prestataire</AppText>
        <LoadingView />
      </Screen>
    );
  }
  if (providerQuery.isError) {
    return (
      <Screen>
        <AppText variant="title">Espace prestataire</AppText>
        <ErrorView error={providerQuery.error} onRetry={providerQuery.refetch} />
      </Screen>
    );
  }

  const provider = providerQuery.data;

  function requestApplication() {
    Alert.alert(
      'Devenir prestataire',
      'Votre demande sera examinée par notre équipe avant activation.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Envoyer la demande',
          onPress: () =>
            apply.mutate(undefined, { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) }),
        },
      ],
    );
  }

  function toggleAvailability(value: boolean) {
    availability.mutate(value, { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) });
  }

  return (
    <Screen>
      <AppText variant="title">Espace prestataire</AppText>

      {!provider ? (
        <Card style={styles.applyCard}>
          <View style={styles.applyIcon}>
            <Icon name="BriefcaseBusiness" size={28} color={colors.primary} />
          </View>
          <AppText variant="h3" weight="700">
            Devenir prestataire
          </AppText>
          <AppText variant="small" muted style={{ textAlign: 'center' }}>
            Proposez vos services, fixez votre disponibilité et recevez des missions à Niamey.
          </AppText>
          <Button title="Envoyer ma demande" icon="Send" loading={apply.isPending} onPress={requestApplication} />
        </Card>
      ) : (
        <>
          <View style={styles.header}>
            <View style={styles.headerTop}>
              <Avatar name={provider.profiles?.full_name} size={48} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="h3" weight="800" style={{ color: colors.surface }}>
                  {provider.profiles?.full_name ?? 'Prestataire'}
                </AppText>
                <AppText variant="small" style={{ color: alpha(colors.surface, 0.7) }}>
                  {provider.profiles?.phone}
                </AppText>
              </View>
              <StatusPill
                label={PROVIDER_STATUS_LABELS[provider.status]}
                tone={PROVIDER_STATUS_TONES[provider.status]}
              />
            </View>

            <View style={styles.stats}>
              <StatCard
                label="Note moyenne"
                value={provider.rating.toFixed(1)}
                icon="Star"
                tone="warning"
                onPress={() => router.push('/provider/profile')}
              />
              <StatCard
                label="Missions réalisées"
                value={String(statsQuery.data?.completed_missions ?? provider.completed_jobs)}
                icon="CircleCheckBig"
                tone="success"
                onPress={() => router.push('/provider/profile')}
              />
            </View>
            <View style={styles.stats}>
              <StatCard
                label="Revenus cumulés"
                value={formatXof(statsQuery.data?.total_revenue ?? 0)}
                icon="WalletCards"
                tone="primary"
                onPress={() => router.push('/provider/earnings')}
              />
              <StatCard
                label="Taux de succès"
                value={`${statsQuery.data?.response_rate ?? 0}%`}
                icon="TrendingUp"
                tone="primary"
                onPress={() => router.push('/provider/earnings')}
              />
            </View>

            {provider.status === 'verified' ? (
              <View style={styles.availabilityRow}>
                <View style={styles.availabilityIcon}>
                  <Icon
                    name={provider.available ? 'Radio' : 'Pause'}
                    size={18}
                    color={provider.available ? colors.success : colors.muted}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="body" weight="700" style={{ color: colors.surface }}>
                    {provider.available ? 'Disponible' : 'En pause'}
                  </AppText>
                  <AppText variant="small" style={{ color: alpha(colors.surface, 0.7) }}>
                    {provider.available ? 'Vous recevez des demandes' : 'Activez pour recevoir des demandes'}
                  </AppText>
                </View>
                <Switch
                  accessibilityLabel="Disponibilité"
                  value={provider.available}
                  onValueChange={toggleAvailability}
                  disabled={availability.isPending}
                  trackColor={{ true: colors.success, false: alpha(colors.surface, 0.25) }}
                  thumbColor={colors.surface}
                />
              </View>
            ) : (
              <View style={styles.noticeRow}>
                <Icon name="ShieldAlert" size={16} color={colors.warning} />
                <AppText variant="small" style={{ color: alpha(colors.surface, 0.8), flex: 1 }}>
                  Votre compte est {PROVIDER_STATUS_LABELS[provider.status].toLowerCase()}. Il doit être
                  vérifié pour recevoir des missions.
                </AppText>
              </View>
            )}
          </View>

          <SectionHeader title="Vos outils" />
          <View style={styles.grid}>
            {ACTIONS.map((a) => (
              <Pressable
                key={String(a.href)}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                onPress={() => router.push(a.href)}
                style={({ pressed }) => [styles.tile, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }]}
              >
                <View style={styles.tileIcon}>
                  <Icon name={a.icon} size={22} color={colors.primary} />
                </View>
                <AppText variant="label" weight="700" numberOfLines={1}>
                  {a.label}
                </AppText>
                <AppText variant="caption" muted numberOfLines={1}>
                  {a.subtitle}
                </AppText>
              </Pressable>
            ))}
          </View>

          <Button
            title="Support prestataire"
            icon="LifeBuoy"
            variant="secondary"
            onPress={() => router.push('/provider/support')}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  applyCard: { gap: spacing.md, alignItems: 'center', padding: spacing.xl },
  applyIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.lg,
    overflow: 'hidden',
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stats: { flexDirection: 'row', gap: spacing.md },
  availabilityRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  availabilityIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: alpha(colors.surface, 0.12),
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    width: '47%',
    flexGrow: 1,
    gap: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  tileIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
});
