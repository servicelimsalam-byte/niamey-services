import { StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { StatusPill } from '@/shared/ui/StatusPill';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { useProviderProfile } from '@/features/providers/provider.hooks';
import { useProfile } from '@/features/auth/auth.hooks';
import { PROVIDER_STATUS_LABELS, PROVIDER_STATUS_TONES } from '@/shared/lib/status';
import { formatDate } from '@/shared/lib/format';
import { colors, spacing } from '@/shared/theme/tokens';

export default function ProviderProfile() {
  const query = useProviderProfile();
  const { profile } = useProfile();

  if (query.isLoading) {
    return (
      <Screen>
        <ScreenHeader title="Profil prestataire" />
        <LoadingView />
      </Screen>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Screen>
        <ScreenHeader title="Profil prestataire" />
        <ErrorView error={query.error} onRetry={query.refetch} />
      </Screen>
    );
  }

  const p = query.data;

  return (
    <Screen>
      <ScreenHeader title="Profil prestataire" />

      <View style={styles.header}>
        <View style={styles.avatar}>
          <AppText variant="h2" style={{ color: colors.surface, fontWeight: '800' }}>
            {(profile?.full_name ?? '?').charAt(0).toUpperCase()}
          </AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="h3" style={{ fontWeight: '800' }}>{profile?.full_name || 'Prestataire'}</AppText>
          <AppText variant="small" muted>{profile?.phone}</AppText>
        </View>
        <StatusPill label={PROVIDER_STATUS_LABELS[p.status]} tone={PROVIDER_STATUS_TONES[p.status]} />
      </View>

      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <Icon name="Star" size={20} color={colors.warning} />
          <AppText variant="h2" style={{ fontWeight: '800' }}>{p.rating.toFixed(1)}</AppText>
          <AppText variant="caption" muted>Note moyenne</AppText>
        </Card>
        <Card style={styles.statCard}>
          <Icon name="CircleCheckBig" size={20} color={colors.success} />
          <AppText variant="h2" style={{ fontWeight: '800' }}>{p.completed_jobs}</AppText>
          <AppText variant="caption" muted>Missions terminées</AppText>
        </Card>
      </View>

      <Card style={{ gap: spacing.sm }}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Informations</AppText>
        <InfoRow label="Véhicule" value={p.vehicle_type ?? 'Non renseigné'} />
        <InfoRow label="Rayon d'intervention" value={p.service_radius_km ? `${p.service_radius_km} km` : 'Non renseigné'} />
        <InfoRow label="Membre depuis" value={formatDate(p.created_at)} />
        <InfoRow label="Disponibilité" value={p.available ? 'Disponible' : 'En pause'} />
      </Card>
    </Screen>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <AppText variant="small" muted style={{ flex: 1 }}>{label}</AppText>
      <AppText variant="body" style={{ fontWeight: '700' }}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: { flexDirection: 'row', gap: spacing.md },
  statCard: { flex: 1, alignItems: 'center', gap: 4 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
});
