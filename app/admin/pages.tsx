import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Field } from '@/shared/ui/Field';
import { StatusPill } from '@/shared/ui/StatusPill';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useConfigStore } from '@/features/config/config.store';
import { useAdminDeleteLegalPage, useAdminUpsertLegalPage, useHydrateConfig } from '@/features/config/config.hooks';
import { getErrorMessage } from '@/shared/lib/errors';
import type { LegalPage } from '@/infrastructure/supabase/types';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const EMPTY_FORM = { id: null as string | null, slug: '', title: '', content: '', status: 'draft' as 'draft' | 'published' };

export default function AdminPages() {
  useHydrateConfig();
  const cfg = useConfigStore();
  const upsert = useAdminUpsertLegalPage();
  const remove = useAdminDeleteLegalPage();

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  function startCreate() {
    setForm(EMPTY_FORM);
    setEditing(true);
  }

  function startEdit(p: LegalPage) {
    setForm({ id: p.id, slug: p.slug, title: p.title, content: p.content, status: p.status });
    setEditing(true);
  }

  function save() {
    if (!form.title.trim() || !form.slug.trim()) {
      Alert.alert('Erreur', 'Le titre et le slug sont requis.');
      return;
    }
    upsert.mutate(
      {
        page_id: form.id,
        slug: form.slug.trim(),
        title: form.title.trim(),
        content: form.content,
        status: form.status,
        sort_order: 0,
      },
      {
        onSuccess: () => {
          setEditing(false);
          Alert.alert('Enregistré', 'Page mise à jour et audité.');
        },
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  function confirmDelete(p: LegalPage) {
    Alert.alert('Supprimer la page', `« ${p.title} » sera définitivement supprimée.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () =>
          remove.mutate(p.id, {
            onSuccess: () => Alert.alert('Supprimée', 'Page supprimée et audité.'),
            onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
          }),
      },
    ]);
  }

  const pages = cfg.legalPages ?? [];

  return (
    <Screen scroll={false}>
      <ScreenHeader title="Pages" subtitle="CGU, confidentialité, FAQ…" right={
        !editing ? (
          <Button title="Nouvelle" size="sm" icon="Plus" onPress={startCreate} />
        ) : undefined
      } />

      {editing ? (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Card style={{ gap: spacing.md }}>
            <AppText variant="h3" style={{ fontWeight: '700' }}>
              {form.id ? 'Modifier la page' : 'Nouvelle page'}
            </AppText>
            <Field label="Titre" value={form.title} onChangeText={(v) => setForm((s) => ({ ...s, title: v }))} />
            <Field label="Slug (identifiant URL)" value={form.slug} onChangeText={(v) => setForm((s) => ({ ...s, slug: v }))} autoCapitalize="none" />
            <View>
              <AppText variant="label" style={{ marginBottom: 4 }}>Contenu</AppText>
              <TextInput
                value={form.content}
                onChangeText={(v) => setForm((s) => ({ ...s, content: v }))}
                multiline
                numberOfLines={10}
                placeholder="Contenu de la page…"
                placeholderTextColor={colors.muted}
                style={styles.textarea}
                accessibilityLabel="Contenu de la page"
              />
            </View>
            <View style={styles.statusRow}>
              <Button title="Brouillon" variant={form.status === 'draft' ? 'secondary' : 'ghost'} onPress={() => setForm((s) => ({ ...s, status: 'draft' }))} disabled={form.status === 'draft'} />
              <Button title="Publier" variant={form.status === 'published' ? 'secondary' : 'ghost'} onPress={() => setForm((s) => ({ ...s, status: 'published' }))} disabled={form.status === 'published'} />
            </View>
            <Button title="Enregistrer" icon="Save" loading={upsert.isPending} onPress={save} />
            <Button title="Annuler" variant="ghost" onPress={() => setEditing(false)} />
          </Card>
        </ScrollView>
      ) : (
        <>
          {cfg.hydrated && pages.length === 0 ? (
            <EmptyState icon="FileText" title="Aucune page" subtitle="Créez votre première page (CGU, confidentialité, FAQ…)." actionLabel="Créer une page" onAction={startCreate} />
          ) : null}
          {pages.map((p) => (
            <Card key={p.id} style={{ gap: spacing.sm }}>
              <View style={styles.pageTop}>
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                    {p.title}
                  </AppText>
                  <AppText variant="caption" muted>
                    /{p.slug}
                  </AppText>
                </View>
                <StatusPill label={p.status === 'published' ? 'Publiée' : 'Brouillon'} tone={p.status === 'published' ? 'success' : 'warning'} />
              </View>
              <View style={styles.actions}>
                <Button title="Modifier" variant="secondary" size="sm" icon="Pencil" onPress={() => startEdit(p)} />
                <Button
                  title={p.status === 'published' ? 'Dépublier' : 'Publier'}
                  variant="ghost"
                  size="sm"
                  onPress={() =>
                    upsert.mutate(
                      { page_id: p.id, slug: p.slug, title: p.title, content: p.content, status: p.status === 'published' ? 'draft' : 'published', sort_order: 0 },
                      { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) },
                    )
                  }
                />
                <Button title="Supprimer" variant="ghost" size="sm" icon="Trash2" onPress={() => confirmDelete(p)} />
              </View>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.huge },
  textarea: {
    minHeight: 160,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    color: colors.text,
    textAlignVertical: 'top',
  },
  statusRow: { flexDirection: 'row', gap: spacing.sm },
  pageTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
