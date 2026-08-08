import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
import { useMyTickets, useCreateTicket } from '@/features/support/support.hooks';
import { TICKET_STATUS_LABELS, TICKET_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

export default function Support() {
  const { data, isLoading, isError, error, refetch } = useMyTickets();
  const create = useCreateTicket();

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  function submit() {
    setFormError('');
    if (subject.trim().length < 3) {
      setFormError('Sujet trop court.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Décrivez votre demande (10 caractères minimum).');
      return;
    }
    create.mutate(
      { subject: subject.trim(), description: description.trim() },
      {
        onSuccess: () => {
          setSubject('');
          setDescription('');
        },
        onError: (e) => setFormError(getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Aide & support" subtitle="Nous répondons sous 24 h" />

      <View style={styles.form}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Nouveau ticket</AppText>
        <Field
          label="Sujet"
          value={subject}
          onChangeText={setSubject}
          placeholder="Ex. : problème de paiement"
          accessibilityLabel="Sujet"
        />
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          placeholder="Expliquez votre problème en détail…"
          error={formError}
          accessibilityLabel="Description"
        />
        <Button title="Envoyer le ticket" icon="Send" loading={create.isPending} onPress={submit} />
      </View>

      <AppText variant="h3" style={{ fontWeight: '700' }}>Mes tickets</AppText>
      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState
          icon="LifeBuoy"
          title="Aucun ticket"
          subtitle="Vos demandes d'assistance apparaîtront ici."
        />
      ) : null}

      {(data ?? []).map((t) => (
        <Card key={t.id} style={styles.ticketCard}>
          <View style={styles.ticketTop}>
            <AppText variant="body" style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
              {t.subject}
            </AppText>
            <StatusPill label={TICKET_STATUS_LABELS[t.status] ?? t.status} tone={TICKET_STATUS_TONES[t.status] ?? 'info'} />
          </View>
          <AppText variant="small" muted numberOfLines={3}>{t.description}</AppText>
          <View style={styles.ticketBottom}>
            <Icon name="Clock" size={14} color={colors.muted} />
            <AppText variant="caption" muted>{formatDateTime(t.updated_at)}</AppText>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md },
  ticketCard: { gap: spacing.sm },
  ticketTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ticketBottom: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
