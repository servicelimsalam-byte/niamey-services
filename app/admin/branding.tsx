import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { LoadingView } from '@/shared/ui/StateView';
import { useConfigStore } from '@/features/config/config.store';
import {
  useAdminUpdateAppSettings,
  useAdminUpdateThemeSettings,
  useHydrateConfig,
} from '@/features/config/config.hooks';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const MODES = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
  { value: 'system', label: 'Système' },
] as const;

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const valid = /^#[0-9A-Fa-f]{6}$/.test(value);
  return (
    <View style={styles.colorRow}>
      <View style={[styles.swatch, { backgroundColor: valid ? value : colors.line }]} />
      <View style={{ flex: 1 }}>
        <Field label={label} value={value} onChangeText={onChange} autoCapitalize="characters" placeholder="#0B5FFF" />
      </View>
    </View>
  );
}

function appInitial(cfg: ReturnType<typeof useConfigStore.getState>['appSettings']) {
  return {
    app_name: cfg?.app_name ?? '',
    short_name: cfg?.short_name ?? '',
    slogan: cfg?.slogan ?? '',
    description: cfg?.description ?? '',
    support_phone: cfg?.support_phone ?? '',
    support_email: cfg?.support_email ?? '',
    logo_url: cfg?.logo_url ?? '',
    contact_whatsapp: cfg?.contact_whatsapp ?? '',
  };
}

function themeInitial(cfg: ReturnType<typeof useConfigStore.getState>['themeSettings']) {
  return {
    mode: cfg?.mode ?? ('system' as const),
    primary_color: cfg?.primary_color ?? '',
    secondary_color: cfg?.secondary_color ?? '',
    accent_color: cfg?.accent_color ?? '',
    success_color: cfg?.success_color ?? '',
    danger_color: cfg?.danger_color ?? '',
    gradient_start: cfg?.gradient_start ?? '',
    gradient_end: cfg?.gradient_end ?? '',
    dark_primary: cfg?.dark_primary ?? '',
    dark_accent: cfg?.dark_accent ?? '',
  };
}

// Formulaire monté uniquement après hydratation : ses useState sont initialisés
// depuis les valeurs réelles de la config à ce moment-là. Le `key` (updated_at)
// force un remontage propre quand la config distante change.
function BrandingForm({
  appSettings,
  themeSettings,
}: {
  appSettings: ReturnType<typeof useConfigStore.getState>['appSettings'];
  themeSettings: ReturnType<typeof useConfigStore.getState>['themeSettings'];
}) {
  const saveApp = useAdminUpdateAppSettings();
  const saveTheme = useAdminUpdateThemeSettings();

  const [app, setApp] = useState(() => appInitial(appSettings));
  const [theme, setTheme] = useState(() => themeInitial(themeSettings));

  function saveIdentity() {
    if (!app.app_name.trim()) {
      Alert.alert('Erreur', 'Le nom de l’application est requis.');
      return;
    }
    saveApp.mutate(
      {
        app_name: app.app_name.trim(),
        short_name: app.short_name.trim() || null,
        slogan: app.slogan.trim() || null,
        description: app.description.trim() || null,
        support_phone: app.support_phone.trim() || null,
        support_email: app.support_email.trim() || null,
        logo_url: app.logo_url.trim() || null,
        contact_whatsapp: app.contact_whatsapp.trim() || null,
      },
      {
        onSuccess: () => Alert.alert('Enregistré', 'Identité mise à jour.'),
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  function saveAppearance() {
    const invalid = [
      theme.primary_color,
      theme.secondary_color,
      theme.accent_color,
      theme.success_color,
      theme.danger_color,
      theme.gradient_start,
      theme.gradient_end,
      theme.dark_primary,
      theme.dark_accent,
    ].filter((c) => c && !/^#[0-9A-Fa-f]{6}$/.test(c));
    if (invalid.length > 0) {
      Alert.alert('Erreur', 'Les couleurs doivent être au format hexadécimal (#RRGGBB).');
      return;
    }
    saveTheme.mutate(
      {
        mode: theme.mode,
        primary_color: theme.primary_color || null,
        secondary_color: theme.secondary_color || null,
        accent_color: theme.accent_color || null,
        success_color: theme.success_color || null,
        danger_color: theme.danger_color || null,
        gradient_start: theme.gradient_start || null,
        gradient_end: theme.gradient_end || null,
        dark_primary: theme.dark_primary || null,
        dark_accent: theme.dark_accent || null,
      },
      {
        onSuccess: () => Alert.alert('Enregistré', 'Apparence mise à jour.'),
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen scroll={false}>
      <ScreenHeader title="Identité & thème" subtitle="Configuration distante, appliquée en temps réel" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3" style={{ fontWeight: '700' }}>Identité de l’application</AppText>
          <Field label="Nom affiché" value={app.app_name} onChangeText={(v) => setApp((s) => ({ ...s, app_name: v }))} />
          <Field label="Nom court" value={app.short_name} onChangeText={(v) => setApp((s) => ({ ...s, short_name: v }))} />
          <Field label="Slogan" value={app.slogan} onChangeText={(v) => setApp((s) => ({ ...s, slogan: v }))} />
          <View>
            <AppText variant="label" style={{ marginBottom: 4 }}>Description</AppText>
            <TextInput
              value={app.description}
              onChangeText={(v) => setApp((s) => ({ ...s, description: v }))}
              multiline
              numberOfLines={4}
              placeholder="Présentation de la plateforme"
              placeholderTextColor={colors.muted}
              style={styles.textarea}
              accessibilityLabel="Description"
            />
          </View>
          <Field label="Téléphone support" value={app.support_phone} onChangeText={(v) => setApp((s) => ({ ...s, support_phone: v }))} keyboardType="phone-pad" />
          <Field label="Email support" value={app.support_email} onChangeText={(v) => setApp((s) => ({ ...s, support_email: v }))} keyboardType="email-address" />
          <Field label="WhatsApp" value={app.contact_whatsapp} onChangeText={(v) => setApp((s) => ({ ...s, contact_whatsapp: v }))} keyboardType="phone-pad" />
          <Field label="URL du logo" value={app.logo_url} onChangeText={(v) => setApp((s) => ({ ...s, logo_url: v }))} autoCapitalize="none" />
          <Button title="Enregistrer l’identité" icon="Save" loading={saveApp.isPending} onPress={saveIdentity} />
          <AppText variant="caption" muted>
            Le nom natif du bundle (icône compilée, identifiant) nécessite un nouveau build — ces valeurs s’appliquent au runtime.
          </AppText>
        </Card>

        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3" style={{ fontWeight: '700' }}>Thème & apparence</AppText>
          <View>
            <AppText variant="label" style={{ marginBottom: 4 }}>Mode d’affichage</AppText>
            <View style={styles.modes}>
              {MODES.map((m) => (
                <Button
                  key={m.value}
                  title={m.label}
                  variant={theme.mode === m.value ? 'secondary' : 'ghost'}
                  onPress={() => setTheme((s) => ({ ...s, mode: m.value }))}
                  disabled={theme.mode === m.value}
                />
              ))}
            </View>
          </View>
          <ColorField label="Couleur primaire" value={theme.primary_color} onChange={(v) => setTheme((s) => ({ ...s, primary_color: v }))} />
          <ColorField label="Couleur secondaire" value={theme.secondary_color} onChange={(v) => setTheme((s) => ({ ...s, secondary_color: v }))} />
          <ColorField label="Couleur d’accent" value={theme.accent_color} onChange={(v) => setTheme((s) => ({ ...s, accent_color: v }))} />
          <ColorField label="Succès" value={theme.success_color} onChange={(v) => setTheme((s) => ({ ...s, success_color: v }))} />
          <ColorField label="Erreur" value={theme.danger_color} onChange={(v) => setTheme((s) => ({ ...s, danger_color: v }))} />
          <ColorField label="Dégradé — début" value={theme.gradient_start} onChange={(v) => setTheme((s) => ({ ...s, gradient_start: v }))} />
          <ColorField label="Dégradé — fin" value={theme.gradient_end} onChange={(v) => setTheme((s) => ({ ...s, gradient_end: v }))} />
          <ColorField label="Primaire (mode sombre)" value={theme.dark_primary} onChange={(v) => setTheme((s) => ({ ...s, dark_primary: v }))} />
          <ColorField label="Accent (mode sombre)" value={theme.dark_accent} onChange={(v) => setTheme((s) => ({ ...s, dark_accent: v }))} />
          <Button title="Enregistrer l’apparence" icon="Palette" loading={saveTheme.isPending} onPress={saveAppearance} />
        </Card>
      </ScrollView>
    </Screen>
  );
}

export default function AdminBranding() {
  useHydrateConfig();
  const cfg = useConfigStore();

  if (!cfg.hydrated) {
    return (
      <Screen>
        <ScreenHeader title="Identité & thème" />
        <LoadingView />
      </Screen>
    );
  }

  const resetKey = `${cfg.appSettings?.updated_at ?? 'none'}|${cfg.themeSettings?.updated_at ?? 'none'}`;

  return <BrandingForm key={resetKey} appSettings={cfg.appSettings} themeSettings={cfg.themeSettings} />;
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.huge },
  colorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  swatch: { width: 40, height: 40, borderRadius: radius.md, borderWidth: 1, borderColor: colors.line },
  textarea: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    color: colors.text,
    textAlignVertical: 'top',
  },
  modes: { flexDirection: 'row', gap: spacing.sm },
});
