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
import { useAdminDisputes, useAdminResolveDispute } from '@/features/admin/admin.hooks';
import { DISPUTE_STATUS_LABELS, DISPUTE_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function AdminDisputes() {
  const { data, isLoading, isError, error, refetch } = useAdminDisputes();
  const resolve = useAdminResolveDispute();
  const [resolution, setResolution] = useState<Record<string, string>>({});

  function onResolve(id: string, status: 'resolved' | 'dismissed') {
    Alert.alert(
      status === 'resolved' ? 'Résoudre le litige' : 'Rejeter le litige',
      'La décision sera tracée dans le journal d’audit.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          style: status === 'dismissed' ? 'destructive' : 'default',
          onPress: () =>
            resolve.mutate(
              { disputeId: id, status, resolution: resolution[id]?.trim() || undefined },
              {
                onSuccess: () => setResolution((r) => ({ ...r, [id]: '' })),
                onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
              },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Litiges" subtitle="Gestion des litiges clients" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState icon="Scale" title="Aucun litige" subtitle="Les litiges signalés apparaîtront ici." />
      ) : null}

      {(data ?? []).map((d) => (
        <Card key={d.id} style={{ gap: spacing.md }}>
          <View style={styles.top}>
            <View style={styles.icon}>
              <Icon name="Scale" size={18} color={colors.danger} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>{d.reason}</AppText>
              <AppText variant="small" muted>
                {d.profiles?.full_name ?? 'Client'} · {formatDateTime(d.created_at)}
              </AppText>
            </View>
            <StatusPill label={DISPUTE_STATUS_LABELS[d.status]} tone={DISPUTE_STATUS_TONES[d.status]} />
          </View>
          {d.details ? <AppText variant="small" muted>{d.details}</AppText> : null}
          {d.resolution ? (
            <View style={styles.resolution}>
              <AppText variant="caption" muted>Décision : {d.resolution}</AppText>
            </View>
          ) : null}
          {d.status === 'open' || d.status === 'under_review' ? (
            <View style={{ gap: spacing.sm }}>
              <Field
                label="Décision (optionnel)"
                value={resolution[d.id] ?? ''}
                onChangeText={(t) => setResolution((r) => ({ ...r, [d.id]: t }))}
                placeholder="Motif de la décision…"
                accessibilityLabel="Décision"
              />
              <View style={styles.actions}>
                <Button title="Rejeter" variant="ghost" onPress={() => onResolve(d.id, 'dismissed')} />
                <Button title="Résoudre" icon="Check" loading={resolve.isPending} onPress={() => onResolve(d.id, 'resolved')} />
              </View>
            </View>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.danger + '14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resolution: {
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
