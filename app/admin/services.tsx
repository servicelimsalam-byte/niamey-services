import { useMemo, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { supabase } from '@/infrastructure/supabase/client';
import type { Service, ServiceCategory } from '@/infrastructure/supabase/types';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

async function listCatalog(): Promise<{ categories: ServiceCategory[]; services: Service[] }> {
  const [c, s] = await Promise.all([
    supabase.from('service_categories').select('*').order('sort_order'),
    supabase.from('services').select('*').order('created_at'),
  ]);
  if (c.error) throw c.error;
  if (s.error) throw s.error;
  return { categories: (c.data ?? []) as ServiceCategory[], services: (s.data ?? []) as Service[] };
}

export default function AdminServices() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [data, setData] = useState<{ categories: ServiceCategory[]; services: Service[] }>({ categories: [], services: [] });
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', category_id: '', base_price: '', description: '' });

  const refresh = async () => {
    try {
      setLoading(true);
      const d = await listCatalog();
      setData(d);
      setError(null);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  };

  const grouped = useMemo(
    () =>
      data.categories.map((cat) => ({
        cat,
        services: data.services.filter((s) => s.category_id === cat.id),
      })),
    [data],
  );

  async function saveService() {
    if (!form.name.trim() || !form.category_id) {
      Alert.alert('Erreur', 'Le nom et la catégorie sont requis.');
      return;
    }
    const price = parseFloat(form.base_price);
    if (Number.isNaN(price) || price < 0) {
      Alert.alert('Erreur', 'Prix de base invalide.');
      return;
    }
    const payload = {
      name: form.name.trim(),
      category_id: form.category_id,
      base_price: price,
      description: form.description.trim() || ' ',
    };
    const { error } = editingService
      ? await supabase.from('services').update(payload).eq('id', editingService.id)
      : await supabase.from('services').insert(payload);
    if (error) {
      Alert.alert('Erreur', getErrorMessage(error));
      return;
    }
    setEditingService(null);
    setShowForm(false);
    setForm({ name: '', category_id: '', base_price: '', description: '' });
    await refresh();
    Alert.alert('Enregistré', 'Service mis à jour.');
  }

  async function toggleActive(s: Service) {
    const { error } = await supabase.from('services').update({ active: !s.active }).eq('id', s.id);
    if (error) {
      Alert.alert('Erreur', getErrorMessage(error));
      return;
    }
    await refresh();
  }

  if (loading) {
    return (
      <Screen>
        <ScreenHeader title="Services" />
        <LoadingView />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen>
        <ScreenHeader title="Services" />
        <ErrorView error={error} onRetry={refresh} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title="Services"
        subtitle="Gestion du catalogue"
        right={
          <Button
            title="Nouveau"
            size="sm"
            icon="Plus"
            onPress={() => {
              setEditingService(null);
              setShowForm(true);
              setForm({ name: '', category_id: data.categories[0]?.id ?? '', base_price: '', description: '' });
            }}
          />
        }
      />

      {showForm ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3" style={{ fontWeight: '700' }}>
            {editingService ? 'Modifier le service' : 'Nouveau service'}
          </AppText>
          <Field label="Nom" value={form.name} onChangeText={(v) => setForm((s) => ({ ...s, name: v }))} />
          <Field label="Prix de base (FCFA)" value={form.base_price} onChangeText={(v) => setForm((s) => ({ ...s, base_price: v }))} keyboardType="numeric" />
          <Field label="Description" value={form.description} onChangeText={(v) => setForm((s) => ({ ...s, description: v }))} />
          <View style={styles.actions}>
            <Button title="Enregistrer" icon="Save" onPress={saveService} />
            <Button
              title="Annuler"
              variant="ghost"
              onPress={() => {
                setEditingService(null);
                setShowForm(false);
                setForm({ name: '', category_id: '', base_price: '', description: '' });
              }}
            />
          </View>
        </Card>
      ) : null}

      {grouped.length === 0 ? (
        <EmptyState icon="Grid2x2" title="Aucune catégorie" subtitle="Le catalogue est vide." />
      ) : null}

      {grouped.map(({ cat, services }) => (
        <View key={cat.id} style={{ gap: spacing.sm }}>
          <AppText variant="h3" weight="700">
            {cat.name}
          </AppText>
          {services.length === 0 ? (
            <AppText variant="small" muted>Aucun service dans cette catégorie.</AppText>
          ) : null}
          {services.map((s) => (
            <Card key={s.id} style={styles.serviceRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {s.name}
                </AppText>
                <AppText variant="small" muted>
                  {s.base_price.toLocaleString('fr-FR')} FCFA
                </AppText>
              </View>
              <Switch
                value={s.active}
                onValueChange={() => toggleActive(s)}
                trackColor={{ false: colors.line, true: colors.success }}
                thumbColor={colors.surface}
                accessibilityLabel={`${s.name} ${s.active ? 'actif' : 'inactif'}`}
              />
              <Button
                title="Modifier"
                variant="ghost"
                size="sm"
                icon="Pencil"
                onPress={() => {
                  setEditingService(s);
                  setShowForm(true);
                  setForm({ name: s.name, category_id: s.category_id, base_price: String(s.base_price), description: s.description === ' ' ? '' : s.description });
                }}
              />
            </Card>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
