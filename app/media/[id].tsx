import { useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useMessages } from '@/features/messaging/messaging.hooks';
import { useConversationCrypto } from '@/features/messaging/hooks/useConversationCrypto';
import { useDecryptedMessages } from '@/features/messaging/hooks/useDecryptedMessages';
import { MessageMedia } from '@/features/messaging/components/MessageMedia';
import { loadDecryptedMedia, getCachedMedia } from '@/features/messaging/lib/media';
import { useMission } from '@/features/missions/mission.hooks';
import { useProfile } from '@/features/auth/auth.hooks';
import { timeAgo } from '@/shared/lib/format';
import { cleanUrl } from '@/shared/ui/MessageBubble';
import type { Message } from '@/infrastructure/supabase/types';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const URL_RE = /https?:\/\/[^\s<>"']+/g;
type Tab = 'photos' | 'documents' | 'audio' | 'links';

/** Cellule photo : déchiffrée à la demande, mise en cache mémoire. */
function DecryptedPhotoCell({ message, convKey }: { message: Message; convKey: Uint8Array | null }) {
  const [uri, setUri] = useState<string | null>(() => {
    const cached = getCachedMedia(message.id);
    return cached?.status === 'ready' ? cached.uri : null;
  });

  useEffect(() => {
    // L'état est initialisé depuis le cache ; le fetch n'est déclenché que si
    // le média n'est pas déjà prêt (setState uniquement en callback async).
    if (getCachedMedia(message.id)?.status === 'ready') return;
    let mounted = true;
    loadDecryptedMedia(message, convKey).then((e) => {
      if (mounted && e.status === 'ready') setUri(e.uri);
    });
    return () => {
      mounted = false;
    };
  }, [message, convKey]);

  return (
    <View style={styles.photoCell}>
      {uri ? (
        <Image source={{ uri }} style={styles.photo} contentFit="cover" transition={120} />
      ) : (
        <View style={styles.photoPlaceholder}>
          <Icon name="Lock" size={16} color={colors.muted} />
        </View>
      )}
    </View>
  );
}

export default function MediaGalleryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const missionId = String(id);
  const messages = useMessages(missionId);
  const missionQuery = useMission(missionId);
  const { profile } = useProfile();
  const myId = profile?.id ?? null;
  const mission = missionQuery.data ?? null;

  const otherUserId = useMemo(() => {
    if (!mission || !myId) return null;
    return mission.provider_id === myId
      ? (mission.service_requests?.customer_id ?? null)
      : mission.provider_id;
  }, [mission, myId]);
  const crypto = useConversationCrypto(missionId, myId, otherUserId);
  const decrypted = useDecryptedMessages(messages.allMessages ?? [], crypto.convKey);

  const [tab, setTab] = useState<Tab>('photos');

  const photos = useMemo(
    () => decrypted.filter((m) => m.media_type === 'image' && m.media_url),
    [decrypted],
  );
  const documents = useMemo(
    () => decrypted.filter((m) => m.media_type === 'file' && m.media_url),
    [decrypted],
  );
  const voices = useMemo(
    () => decrypted.filter((m) => m.media_type === 'voice' && m.media_url),
    [decrypted],
  );
  const links = useMemo(() => {
    const out: { message: Message; url: string }[] = [];
    for (const m of decrypted) {
      const text = m.decryptedBody ?? '';
      if (!text) continue;
      for (const url of text.match(URL_RE) ?? []) {
        out.push({ message: m, url: cleanUrl(url) });
      }
    }
    return out;
  }, [decrypted]);

  const counts = { photos: photos.length, documents: documents.length, audio: voices.length, links: links.length };

  const renderEmpty = (icon: IconName, title: string, subtitle: string) =>
    !messages.isLoading && !messages.isError ? (
      <EmptyState icon={icon} title={title} subtitle={subtitle} />
    ) : null;

  return (
    <View style={styles.flex}>
      <ScreenHeader
        title="Médias de la conversation"
        subtitle={`${counts.photos} photo(s) · ${counts.documents} document(s) · ${counts.audio} audio(s) · ${counts.links} lien(s)`}
      />

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['photos', 'documents', 'audio', 'links'] as const).map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            onPress={() => setTab(t)}
            style={[styles.tab, tab === t && styles.tabActive]}
          >
            <AppText variant="label" weight={tab === t ? '700' : '500'} style={{ color: tab === t ? colors.primary : colors.muted }}>
              {t === 'photos'
                ? `Photos ${counts.photos}`
                : t === 'documents'
                  ? `Documents ${counts.documents}`
                  : t === 'audio'
                    ? `Audios ${counts.audio}`
                    : `Liens ${counts.links}`}
            </AppText>
          </Pressable>
        ))}
      </View>

      {messages.isLoading ? <LoadingView /> : null}
      {messages.isError ? <ErrorView error={messages.error} onRetry={messages.refetch} /> : null}

      {!messages.isLoading && !messages.isError && tab === 'photos' && photos.length === 0
        ? renderEmpty('Image', 'Aucune photo', 'Les photos échangées dans cette conversation apparaîtront ici.')
        : null}
      {!messages.isLoading && !messages.isError && tab === 'documents' && documents.length === 0
        ? renderEmpty('FileText', 'Aucun document', 'Les documents échangés apparaîtront ici.')
        : null}
      {!messages.isLoading && !messages.isError && tab === 'audio' && voices.length === 0
        ? renderEmpty('Mic', 'Aucun message vocal', 'Les messages vocaux apparaîtront ici.')
        : null}
      {!messages.isLoading && !messages.isError && tab === 'links' && links.length === 0
        ? renderEmpty('Link', 'Aucun lien', 'Les liens partagés dans les messages apparaîtront ici.')
        : null}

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
              style={({ pressed }) => [styles.photoCell, pressed && { opacity: 0.7 }]}
            >
              <DecryptedPhotoCell message={item} convKey={crypto.convKey} />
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
            <View style={styles.docRow}>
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
              <Icon name="Lock" size={14} color={colors.muted} />
            </View>
          )}
          contentContainerStyle={styles.listContent}
          style={styles.list}
        />
      ) : null}

      {!messages.isLoading && !messages.isError && tab === 'audio' && voices.length > 0 ? (
        <FlatList
          data={voices}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => (
            <View style={styles.docRow}>
              <View style={styles.audioIcon}>
                <Icon name="Mic" size={20} color={colors.danger} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="label" weight="700">
                  Message vocal
                </AppText>
                <AppText variant="caption" muted>
                  {timeAgo(item.created_at)}
                </AppText>
              </View>
              <View style={styles.playerWrap}>
                <MessageMedia message={item} convKey={crypto.convKey} mine={item.sender_id === myId} />
              </View>
            </View>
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
              accessibilityRole="link"
              accessibilityLabel={`Ouvrir le lien ${item.url}`}
              onPress={() => Linking.openURL(item.url).catch(() => undefined)}
              style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.docIcon}>
                <Icon name="Link" size={20} color={colors.info} />
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="label" weight="700" numberOfLines={1} style={{ color: colors.info }}>
                  {item.url}
                </AppText>
                <AppText variant="caption" muted>
                  Partagé {timeAgo(item.message.created_at)}
                </AppText>
              </View>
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
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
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
  audioIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerWrap: { flex: 1, alignItems: 'flex-end' },
});
