import { useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { LoadingView } from '@/shared/ui/StateView';
import { useConfigStore } from '@/features/config/config.store';
import { useAdminSetFeatureFlag, useHydrateConfig } from '@/features/config/config.hooks';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

const KNOWN_FLAGS: { key: string; label: string; description: string }[] = [
  { key: 'voice_messages', label: 'Messages vocaux', description: 'Enregistrement et envoi de messages vocaux dans la messagerie.' },
  { key: 'media_upload', label: 'Envoi de médias', description: 'Photos et documents dans la messagerie.' },
  { key: 'wallet', label: 'Portefeuille', description: 'Portefeuille et versements prestataires.' },
  { key: 'reviews', label: 'Avis', description: 'Notation des prestataires après mission.' },
  { key: 'promotions', label: 'Promotions', description: 'Codes de réduction et campagnes.' },
  { key: 'support_chat', label: 'Support', description: 'Tickets de support.' },
];

export default function AdminFeatureFlags() {
  useHydrateConfig();
  const cfg = useConfigStore();
  const setFlag = useAdminSetFeatureFlag();
  const [newKey, setNewKey] = useState('');
  const [newDesc, setNewDesc] = useState('');

  function toggle(key: string, enabled: boolean) {
    setFlag.mutate(
      { key, enabled },
      { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) },
    );
  }

  function createFlag() {
    const key = newKey.trim();
    if (!key) {
      Alert.alert('Erreur', 'Un nom de flag est requis.');
      return;
    }
    setFlag.mutate(
      { key, enabled: false, description: newDesc.trim() || null },
      {
        onSuccess: () => {
          setNewKey('');
          setNewDesc('');
          Alert.alert('Créé', 'Flag créé et audité.');
        },
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  const flags = cfg.featureFlags ?? [];
  const all = KNOWN_FLAGS.map((kf) => ({ ...kf, enabled: flags.find((f) => f.key === kf.key)?.enabled ?? false }));

  return (
    <Screen>
      <ScreenHeader title="Fonctionnalités" subtitle="Activation à distance" />

      <Card style={{ gap: spacing.md, backgroundColor: colors.warningSoft }}>
        <AppText variant="small">
          Les feature flags contrôlent l’interface, pas la sécurité : les permissions backend restent toujours actives.
        </AppText>
      </Card>

      {!cfg.hydrated ? <LoadingView /> : null}

      {all.map((f) => (
        <Card key={f.key} style={styles.flagRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>{f.label}</AppText>
            <AppText variant="small" muted>{f.description}</AppText>
          </View>
          <Switch
            value={f.enabled}
            onValueChange={(v) => toggle(f.key, v)}
            trackColor={{ false: colors.line, true: colors.primary }}
            thumbColor={colors.surface}
            accessibilityLabel={`${f.label} ${f.enabled ? 'activée' : 'désactivée'}`}
          />
        </Card>
      ))}

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Nouveau flag</AppText>
        <Field label="Clé" value={newKey} onChangeText={setNewKey} autoCapitalize="none" placeholder="ex: live_tracking" />
        <Field label="Description" value={newDesc} onChangeText={setNewDesc} />
        <Button title="Créer le flag" icon="Plus" onPress={createFlag} loading={setFlag.isPending} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
