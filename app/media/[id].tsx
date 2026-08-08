import { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useMessages } from '@/features/messaging/messaging.hooks';
import { timeAgo } from '@/shared/lib/format';
import type { Message } from '@/infrastructure/supabase/types';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const URL_RE = /https?:\/\/[^\s<>"']+/g;
type Tab = 'photos' | 'documents' | 'links';

export default function MediaGalleryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const missionId = String(id);
  const messages = useMessages(missionId);
  const [tab, setTab] = useState<Tab>('photos');

  const photos = useMemo(
    () => (messages.allMessages ?? []).filter((m) => m.media_type === 'image' && m.media_url),
    [messages.allMessages],
  );
  const documents = useMemo(
    () => (messages.allMessages ?? []).filter((m) => m.media_type === 'file' && m.media_url),
    [messages.allMessages],
  );
  const links = useMemo(() => {
    const out: { message: Message; url: string }[] = [];
    for (const m of messages.allMessages ?? []) {
      if (!m.body) continue;
      for (const url of m.body.match(URL_RE) ?? []) {
        out.push({ message: m, url });
      }
    }
    return out;
  }, [messages.allMessages]);

  const counts = { photos: photos.length, documents: documents.length, links: links.length };

  return (
    <View style={styles.flex}>
      <ScreenHeader title="Médias de la conversation" subtitle={`${counts.photos} photo(s) · ${counts.documents} document(s) · ${counts.links} lien(s)`} />

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['photos', 'documents', 'links'] as const).map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            onPress={() => setTab(t)}
            style={[styles.tab, tab === t && styles.tabActive]}
          >
            <AppText variant="label" weight={tab === t ? '700' : '500'} style={{ color: tab === t ? colors.primary : colors.muted }}>
              {t === 'photos' ? `Photos ${counts.photos}` : t === 'documents' ? `Documents ${counts.documents}` : `Liens ${counts.links}`}
            </AppText>
          </Pressable>
        ))}
      </View>

      {messages.isLoading ? <LoadingView /> : null}
      {messages.isError ? <ErrorView error={messages.error} onRetry={messages.refetch} /> : null}

      {!messages.isLoading && !messages.isError && tab === 'photos' && photos.length === 0 ? (
        <EmptyState icon="Image" title="Aucune photo" subtitle="Les photos échangées dans cette conversation apparaîtront ici." />
      ) : null}
      {!messages.isLoading && !messages.isError && tab === 'documents' && documents.length === 0 ? (
        <EmptyState icon="FileText" title="Aucun document" subtitle="Les documents échangés apparaîtront ici." />
      ) : null}
      {!messages.isLoading && !messages.isError && tab === 'links' && links.length === 0 ? (
        <EmptyState icon="Link" title="Aucun lien" subtitle="Les liens partagés dans les messages apparaîtront ici." />
      ) : null}

      {!messages.isLoading && !messages.isError && tab === 'photos' && photos.length > 0 ? (
        <FlatList
          data={photos}
          keyExtractor={(m) => m.id}
          numColumns={3}
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel={`Photo du ${timeAgo(item.created_at)}`}
              onPress={() => Linking.openURL(item.media_url ?? '').catch(() => undefined)}
              style={({ pressed }) => [styles.photoCell, pressed && { opacity: 0.7 }]}
            >
              <Image source={{ uri: item.media_url ?? '' }} style={styles.photo} contentFit="cover" transition={120} />
            </Pressable>
          )}
          contentContainerStyle={styles.listContent}
          style={styles.list}
        />
      ) : null}

      {!messages.isLoading && !messages.isError && tab === 'documents' && documents.length > 0 ? (
        <FlatList
          data={documents}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ouvrir le document ${item.media_name ?? ''}`}
              onPress={() => Linking.openURL(item.media_url ?? '').catch(() => undefined)}
              style={({ pressed }) => [styles.docRow, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.docIcon}>
                <Icon name="FileText" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="label" weight="700" numberOfLines={1}>
                  {item.media_name ?? 'Document'}
                </AppText>
                <AppText variant="caption" muted>
                  {item.media_size ? `${(item.media_size / 1024).toFixed(0)} Ko` : ''} · {timeAgo(item.created_at)}
                </AppText>
              </View>
              <Icon name="ExternalLink" size={16} color={colors.muted} />
            </Pressable>
          )}
          contentContainerStyle={styles.listContent}
          style={styles.list}
        />
      ) : null}

      {!messages.isLoading && !messages.isError && tab === 'links' && links.length > 0 ? (
        <FlatList
          data={links}
          keyExtractor={(l, i) => l.message.id + i}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Ouvrir le lien ${item.url}`}
              onPress={() => Linking.openURL(item.url).catch(() => undefined)}
              style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.docIcon}>
                <Icon name="Link" size={20} color={colors.info} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="label" weight="700" numberOfLines={1}>
                  {item.url}
                </AppText>
                <AppText variant="caption" muted>
                  Partagé {timeAgo(item.message.created_at)}
                </AppText>
              </View>
              <Icon name="ExternalLink" size={16} color={colors.muted} />
            </Pressable>
          )}
          contentContainerStyle={styles.listContent}
          style={styles.list}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.canvas },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 3,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    gap: 2,
  },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primarySoft },
  list: { flex: 1 },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge, gap: spacing.sm },
  gridRow: { gap: spacing.sm, marginBottom: spacing.sm },
  photoCell: { flex: 1, aspectRatio: 1, borderRadius: radius.md, overflow: 'hidden' },
  photo: { flex: 1, borderRadius: radius.md },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  docIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
