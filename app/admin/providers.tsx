import { Alert, StyleSheet, View } from 'react-native';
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
import { useAdminProviders, useAdminSetProviderStatus } from '@/features/admin/admin.hooks';
import { PROVIDER_STATUS_LABELS, PROVIDER_STATUS_TONES } from '@/shared/lib/status';
import { getErrorMessage } from '@/shared/lib/errors';
import type { ProviderProfile } from '@/infrastructure/supabase/types';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const ACTIONS: { status: ProviderProfile['status']; label: string; danger?: boolean }[] = [
  { status: 'verified', label: 'Vérifier' },
  { status: 'suspended', label: 'Suspendre', danger: true },
  { status: 'rejected', label: 'Rejeter', danger: true },
];

export default function AdminProviders() {
  const { data, isLoading, isError, error, refetch } = useAdminProviders();
  const setStatus = useAdminSetProviderStatus();

  function changeStatus(provider: ProviderProfile, status: ProviderProfile['status']) {
    Alert.alert(
      `${status === 'verified' ? 'Vérifier' : status === 'suspended' ? 'Suspendre' : 'Rejeter'} le prestataire`,
      'Cette action est tracée dans le journal d’audit.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          style: status === 'verified' ? 'default' : 'destructive',
          onPress: () =>
            setStatus.mutate(
              { providerId: provider.id, status },
              { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Prestataires" subtitle="Vérification et modération" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState icon="BriefcaseBusiness" title="Aucun prestataire" />
      ) : null}

      {(data ?? []).map((p) => (
        <Card key={p.id} style={{ gap: spacing.md }}>
          <View style={styles.top}>
            <Avatar name={p.profiles?.full_name} size={44} />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                {p.profiles?.full_name ?? 'Prestataire'}
              </AppText>
              <AppText variant="small" muted>{p.profiles?.phone ?? '—'}</AppText>
            </View>
            <StatusPill label={PROVIDER_STATUS_LABELS[p.status]} tone={PROVIDER_STATUS_TONES[p.status]} />
          </View>
          <View style={styles.meta}>
            <Icon name="Star" size={13} color={colors.warning} />
            <AppText variant="caption" muted>
              {p.rating.toFixed(1)} · {p.vehicle_type ?? 'Véhicule non renseigné'} · {p.completed_jobs} missions
            </AppText>
          </View>
          <View style={styles.actions}>
            {ACTIONS.map((a) => (
              <Button
                key={a.status}
                title={a.label}
                variant={a.danger ? 'ghost' : 'secondary'}
                onPress={() => changeStatus(p, a.status)}
                disabled={p.status === a.status}
              />
            ))}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
