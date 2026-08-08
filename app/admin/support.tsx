import { Alert, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { StatusPill } from '@/shared/ui/StatusPill';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useAdminTickets, useAdminUpdateTicket } from '@/features/admin/admin.hooks';
import { TICKET_STATUS_LABELS, TICKET_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { spacing } from '@/shared/theme/tokens';

const STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

export default function AdminSupport() {
  const { data, isLoading, isError, error, refetch } = useAdminTickets();
  const update = useAdminUpdateTicket();

  function changeStatus(id: string, status: string) {
    Alert.alert('Mettre à jour le ticket', 'Cette action est tracée dans le journal d’audit.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Confirmer',
        onPress: () => update.mutate({ ticketId: id, status }, { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) }),
      },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title="Support" subtitle="Tickets des utilisateurs" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState icon="LifeBuoy" title="Aucun ticket" />
      ) : null}

      {(data ?? []).map((t) => (
        <Card key={t.id} style={{ gap: spacing.sm }}>
          <View style={styles.top}>
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>{t.subject}</AppText>
              <AppText variant="small" muted>
                {t.profiles?.full_name ?? 'Utilisateur'} · {formatDateTime(t.created_at)}
              </AppText>
            </View>
            <StatusPill label={TICKET_STATUS_LABELS[t.status] ?? t.status} tone={TICKET_STATUS_TONES[t.status] ?? 'info'} />
          </View>
          <AppText variant="small" muted>{t.description}</AppText>
          <View style={styles.actions}>
            {STATUSES.filter((s) => s !== t.status).map((s) => (
              <Button
                key={s}
                title={TICKET_STATUS_LABELS[s] ?? s}
                variant="ghost"
                loading={update.isPending}
                onPress={() => changeStatus(t.id, s)}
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
