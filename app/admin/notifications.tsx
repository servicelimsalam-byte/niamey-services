import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { useAdminNotify, useAdminUsers } from '@/features/admin/admin.hooks';
import { getErrorMessage } from '@/shared/lib/errors';
import { spacing } from '@/shared/theme/tokens';

export default function AdminNotifications() {
  const users = useAdminUsers();
  const notify = useAdminNotify();

  const [userId, setUserId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');

  function send() {
    setError('');
    if (!userId) {
      setError('Sélectionnez un utilisateur.');
      return;
    }
    if (title.trim().length < 3 || body.trim().length < 3) {
      setError('Le titre et le message sont obligatoires.');
      return;
    }
    notify.mutate(
      { userId, title: title.trim(), body: body.trim() },
      {
        onSuccess: () => {
          setTitle('');
          setBody('');
          Alert.alert('Notification envoyée', 'Le destinataire la verra dans son centre de notifications.');
        },
        onError: (e) => setError(getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Notifications" subtitle="Envoyer une notification à un utilisateur" />

      {users.isLoading ? <LoadingView /> : null}
      {users.isError ? <ErrorView error={users.error} onRetry={users.refetch} /> : null}

      {!users.isLoading && !users.isError ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3" style={{ fontWeight: '700' }}>Destinataire</AppText>
          <View style={styles.selectList}>
            {(users.data ?? []).slice(0, 50).map((u) => {
              const active = userId === u.id;
              return (
                <Button
                  key={u.id}
                  title={u.full_name || u.phone || 'Utilisateur'}
                  variant={active ? 'secondary' : 'ghost'}
                  onPress={() => setUserId(active ? '' : u.id)}
                />
              );
            })}
          </View>
          <Field
            label="Titre"
            value={title}
            onChangeText={setTitle}
            placeholder="Ex. : Nouveauté"
            accessibilityLabel="Titre"
          />
          <Field
            label="Message"
            value={body}
            onChangeText={setBody}
            multiline
            placeholder="Votre message…"
            error={error}
            accessibilityLabel="Message"
          />
          <Button title="Envoyer" icon="Send" loading={notify.isPending} onPress={send} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  selectList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
