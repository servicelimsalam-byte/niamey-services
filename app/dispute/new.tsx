import { useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Chip } from '@/shared/ui/Chip';
import { Button } from '@/shared/ui/Button';
import { useCreateDispute } from '@/features/disputes/dispute.hooks';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const REASONS = [
  { key: 'service_non_conforme', label: 'Service non conforme' },
  { key: 'objet_endommage', label: 'Objet endommagé / perdu' },
  { key: 'retard', label: 'Retard important' },
  { key: 'prix_non_respecte', label: 'Prix non respecté' },
  { key: 'comportement', label: 'Comportement inapproprié' },
  { key: 'autre', label: 'Autre' },
];

export default function NewDispute() {
  const { requestId, missionId } = useLocalSearchParams<{ requestId: string; missionId: string }>();
  const router = useRouter();
  const create = useCreateDispute();

  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');

  function submit() {
    setError('');
    if (!reason) {
      setError('Choisissez un motif de litige.');
      return;
    }
    if (!requestId) {
      setError('Demande introuvable.');
      return;
    }
    create.mutate(
      { requestId, reason, details: details.trim() || null },
      {
        onSuccess: () => {
          Alert.alert('Litige enregistré', 'Notre équipe va examiner votre demande.', [
            {
              text: 'OK',
              onPress: () => {
                if (missionId) {
                  router.replace({ pathname: '/mission/[id]', params: { id: missionId } });
                } else {
                  router.back();
                }
              },
            },
          ]);
        },
        onError: (e) => setError(getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen keyboard>
      <ScreenHeader title="Signaler un problème" subtitle="Un litige est examiné par notre équipe" />

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h3" weight="700">Motif du litige</AppText>
        <View style={styles.chips}>
          {REASONS.map((r) => (
            <Chip
              key={r.key}
              label={r.label}
              selected={reason === r.key}
              onPress={() => {
                setReason(r.key);
                setError('');
              }}
            />
          ))}
        </View>
        {error ? (
          <AppText variant="small" style={{ color: colors.danger }}>
            {error}
          </AppText>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <AppText variant="label" muted style={{ textTransform: 'uppercase' }} weight="700">
          Détails (optionnel)
        </AppText>
        <TextInput
          value={details}
          onChangeText={setDetails}
          placeholder="Décrivez précisément ce qui s'est passé…"
          placeholderTextColor={colors.muted}
          multiline
          numberOfLines={5}
          style={styles.textarea}
          accessibilityLabel="Détails du litige"
        />
        <AppText variant="caption" muted>
          Les informations partagées restent confidentielles et servent uniquement au traitement du litige.
        </AppText>
      </Card>

      <Button title="Envoyer le litige" icon="Scale" loading={create.isPending} onPress={submit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  textarea: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.canvas,
    color: colors.text,
    textAlignVertical: 'top',
  },
});
