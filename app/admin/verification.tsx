import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useAdminProviders, useAdminSetProviderStatus } from '@/features/admin/admin.hooks';
import { formatDate, initials } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function AdminVerification() {
  const router = useRouter();
  const { data, isLoading, isError, error, refetch } = useAdminProviders();
  const setStatus = useAdminSetProviderStatus();

  const pending = (data ?? []).filter((p) => p.status === 'pending');

  function decide(providerId: string, status: 'verified' | 'rejected') {
    Alert.alert(
      status === 'verified' ? 'Vérifier le prestataire' : 'Rejeter la demande',
      status === 'verified'
        ? 'Le prestataire pourra recevoir des missions.'
        : 'La demande sera rejetée définitivement.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          style: status === 'verified' ? 'default' : 'destructive',
          onPress: () =>
            setStatus.mutate(
              { providerId, status },
              { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title="Vérifications"
        subtitle={`${pending.length} demande${pending.length > 1 ? 's' : ''} en attente`}
      />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && pending.length === 0 ? (
        <EmptyState
          icon="BadgeCheck"
          title="Aucune demande en attente"
          subtitle="Toutes les demandes de prestataire ont été traitées."
          actionLabel="Voir tous les prestataires"
          onAction={() => router.push('/admin/providers')}
        />
      ) : null}

      {pending.map((p) => (
        <Card key={p.id} style={{ gap: spacing.md }}>
          <View style={styles.top}>
            <View style={styles.avatar}>
              <AppText variant="body" style={{ color: colors.surface, fontWeight: '800' }}>
                {initials(p.profiles?.full_name)}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {p.profiles?.full_name ?? 'Prestataire'}
              </AppText>
              <AppText variant="small" muted>{p.profiles?.phone}</AppText>
              <AppText variant="caption" muted>
                Demande le {formatDate(p.created_at)}
              </AppText>
            </View>
          </View>
          <View style={styles.info}>
            <Icon name="Car" size={16} color={colors.muted} />
            <AppText variant="small" muted>{p.vehicle_type ?? 'Véhicule non renseigné'}</AppText>
          </View>
          <View style={styles.actions}>
            <Button title="Rejeter" variant="ghost" onPress={() => decide(p.id, 'rejected')} />
            <Button title="Vérifier" icon="BadgeCheck" onPress={() => decide(p.id, 'verified')} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
