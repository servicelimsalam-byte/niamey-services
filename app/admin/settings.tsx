import { useState } from 'react';
import { Alert } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { supabase } from '@/infrastructure/supabase/client';
import type { PlatformSettings } from '@/infrastructure/supabase/types';
import { getErrorMessage } from '@/shared/lib/errors';
import { spacing } from '@/shared/theme/tokens';

const SETTING_LABELS: Record<string, string> = {
  platform_fee_pct: 'Commission plateforme (%)',
  support_phone: 'Téléphone support',
};

async function listSettings(): Promise<PlatformSettings[]> {
  const { data, error } = await supabase.from('platform_settings').select('*').order('key');
  if (error) throw error;
  return (data ?? []) as PlatformSettings[];
}

async function saveSetting(key: string, value: string): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase
    .from('platform_settings')
    .update({ value, updated_by: user?.id ?? null })
    .eq('key', key);
  if (error) throw error;
}

export default function AdminSettings() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['platform-settings'], queryFn: listSettings });
  const save = useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) => saveSetting(key, value),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform-settings'] }),
  });
  const [values, setValues] = useState<Record<string, string>>({});

  const settings = query.data ?? [];

  function update(key: string, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  function onSave(key: string) {
    const value = (values[key] ?? settings.find((s) => s.key === key)?.value ?? '').trim();
    if (!value) {
      Alert.alert('Erreur', 'La valeur ne peut pas être vide.');
      return;
    }
    save.mutate(
      { key, value },
      {
        onSuccess: () => Alert.alert('Enregistré', 'Paramètre mis à jour.'),
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Paramètres plateforme" subtitle="Configuration globale" />

      {query.isLoading ? <LoadingView /> : null}
      {query.isError ? <ErrorView error={query.error} onRetry={query.refetch} /> : null}

      {!query.isLoading && !query.isError
        ? settings.map((s) => {
            const value = values[s.key] ?? s.value;
            return (
              <Card key={s.key} style={{ gap: spacing.md }}>
                <AppText variant="h3" style={{ fontWeight: '700' }}>
                  {SETTING_LABELS[s.key] ?? s.key}
                </AppText>
                <Field
                  label="Valeur"
                  value={value}
                  onChangeText={(v) => update(s.key, v)}
                  keyboardType={s.key === 'platform_fee_pct' ? 'decimal-pad' : 'default'}
                  accessibilityLabel={`Valeur de ${s.key}`}
                />
                <Button
                  title="Enregistrer"
                  icon="Check"
                  loading={save.isPending}
                  onPress={() => onSave(s.key)}
                />
              </Card>
            );
          })
        : null}
    </Screen>
  );
}
