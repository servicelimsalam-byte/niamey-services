import { useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Chip } from '@/shared/ui/Chip';
import { Icon } from '@/shared/ui/Icon';
import { useProfile, useUpdateProfile } from '@/features/auth/auth.hooks';
import { useMySettings, useUpdateSettings } from '@/features/settings/settings.hooks';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

const THEME_MODES = [
  { value: 'system', label: 'Système' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
] as const;

export default function Settings() {
  const { profile } = useProfile();
  const update = useUpdateProfile();
  const settingsQuery = useMySettings();
  const saveSettings = useUpdateSettings();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [error, setError] = useState('');

  const settings = settingsQuery.data;

  function setPreference(patch: Parameters<typeof saveSettings.mutate>[0]) {
    saveSettings.mutate(patch, {
      onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
    });
  }

  function save() {
    setError('');
    if (fullName.trim().length < 2) {
      setError('Le nom doit contenir au moins 2 caractères.');
      return;
    }
    update.mutate(
      { full_name: fullName.trim() },
      {
        onSuccess: () => Alert.alert('Enregistré', 'Vos informations ont été mises à jour.'),
        onError: (e) => setError(getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Paramètres" subtitle="Informations du compte" />

      <Card style={styles.profileCard}>
        <View style={styles.avatar}>
          <AppText variant="h2" style={{ color: colors.surface, fontWeight: '800' }}>
            {(profile?.full_name ?? '?').charAt(0).toUpperCase()}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>{profile?.full_name || 'Utilisateur'}</AppText>
          <AppText variant="small" muted>{profile?.phone}</AppText>
        </View>
      </Card>

      <View style={{ gap: spacing.md }}>
        <Field
          label="Nom complet"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Votre nom"
          error={error}
          accessibilityLabel="Nom complet"
        />
        <Button title="Enregistrer" icon="Check" loading={update.isPending} onPress={save} />
      </View>

      <AppText variant="h3" style={{ fontWeight: '700' }}>Préférences</AppText>
      <Card style={{ gap: spacing.md }}>
        <View style={styles.switchRow}>
          <View style={styles.switchIcon}>
            <Icon name="Bell" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>Notifications</AppText>
            <AppText variant="small" muted>Alertes d’activité dans l’application</AppText>
          </View>
          <Switch
            accessibilityLabel="Notifications"
            value={settings?.notifications_enabled ?? true}
            onValueChange={(v) => setPreference({ notifications_enabled: v })}
            disabled={saveSettings.isPending}
            trackColor={{ true: colors.primary }}
          />
        </View>
        <View style={styles.switchRow}>
          <View style={styles.switchIcon}>
            <Icon name="BellRing" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>Notifications push</AppText>
            <AppText variant="small" muted>Alertes même application fermée</AppText>
          </View>
          <Switch
            accessibilityLabel="Notifications push"
            value={settings?.push_enabled ?? true}
            onValueChange={(v) => setPreference({ push_enabled: v })}
            disabled={saveSettings.isPending}
            trackColor={{ true: colors.primary }}
          />
        </View>
        <View style={styles.switchRow}>
          <View style={styles.switchIcon}>
            <Icon name="Mail" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>Emails</AppText>
            <AppText variant="small" muted>Récapitulatifs et confirmations par email</AppText>
          </View>
          <Switch
            accessibilityLabel="Emails"
            value={settings?.email_notifications ?? true}
            onValueChange={(v) => setPreference({ email_notifications: v })}
            disabled={saveSettings.isPending}
            trackColor={{ true: colors.primary }}
          />
        </View>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Thème</AppText>
        <View style={styles.chips}>
          {THEME_MODES.map((m) => (
            <Chip
              key={m.value}
              label={m.label}
              selected={(settings?.theme_mode ?? 'system') === m.value}
              onPress={() => setPreference({ theme_mode: m.value })}
            />
          ))}
        </View>
      </Card>

      <Card>
        <View style={styles.aboutRow}>
          <Icon name="Info" size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <AppText variant="body" style={{ fontWeight: '700' }}>Niamey Services</AppText>
            <AppText variant="small" muted>Version 1.0.0 · Expo SDK 56</AppText>
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  switchIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
});
