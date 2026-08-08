import { memo, useMemo } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Icon } from './Icon';
import type { Message } from '@/infrastructure/supabase/types';
import { timeAgo } from '@/shared/lib/format';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

// Détection stricte d'URLs http(s) : pas de transformation du texte arbitraire.
const URL_RE = /https?:\/\/[^\s<>"']+/g;
const URL_RE_ISOLATED = /^https?:\/\/[^\s<>"']+$/i;
const TRAILING_PUNCT = /[.,;:!?]+$/;

/** Nettoie une URL détectée (ponctuation de fin de phrase exclue). */
export function cleanUrl(url: string): string {
  return url.replace(TRAILING_PUNCT, '');
}

export function LinkifyText({
  text,
  style,
}: {
  text: string;
  style?: { color: string };
}) {
  const parts = useMemo(() => text.split(URL_RE), [text]);
  return (
    <AppText variant="small" style={style}>
      {parts.map((part, i) =>
        URL_RE_ISOLATED.test(part) ? (
          <AppText
            key={i}
            variant="small"
            weight="700"
            style={{ color: colors.primary, textDecorationLine: 'underline' }}
            onPress={() => Linking.openURL(cleanUrl(part)).catch(() => undefined)}
          >
            {cleanUrl(part)}
          </AppText>
        ) : (
          part
        ),
      )}
    </AppText>
  );
}

interface MessageBubbleProps {
  message: Message;
  mine: boolean;
  /** Texte déchiffré (E2EE) à afficher à la place du corps. */
  decryptedBody?: string | null;
  /** True si le contenu chiffré n'a pas pu être déchiffré. */
  decryptError?: boolean;
  /** Rendu du média (déchiffré) fourni par la couche messagerie. */
  mediaRenderer?: (message: Message) => React.ReactNode;
  selected?: boolean;
  highlight?: boolean;
  replyingTo?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onReplyPress?: () => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  mine,
  decryptedBody,
  decryptError = false,
  mediaRenderer,
  selected = false,
  highlight = false,
  replyingTo = false,
  onPress,
  onLongPress,
  onReplyPress,
}: MessageBubbleProps) {
  const fg = mine ? colors.surface : colors.text;
  const showEdited = message.edited_at != null;
  const encrypted = message.body_ciphertext != null && message.body_iv != null;

  function renderContent() {
    if (message.deleted_for_all) {
      return (
        <View style={styles.deletedRow}>
          <Icon name="Ban" size={14} color={fg} style={{ opacity: 0.6 }} />
          <AppText variant="small" style={{ color: fg, opacity: 0.65, fontStyle: 'italic' }}>
            Message supprimé
          </AppText>
        </View>
      );
    }
    if (message.media_type && message.media_url) {
      if (mediaRenderer) return mediaRenderer(message);
      // Fallback sans déchiffrement : le contenu est chiffré, on ne l'affiche pas.
      return (
        <View style={styles.deletedRow}>
          <Icon name="Lock" size={14} color={fg} style={{ opacity: 0.6 }} />
          <AppText variant="small" style={{ color: fg, opacity: 0.7, fontStyle: 'italic' }}>
            {message.media_type === 'voice' ? 'Message vocal' : 'Média'}
          </AppText>
        </View>
      );
    }
    if (decryptError) {
      return (
        <View style={styles.deletedRow}>
          <Icon name="Lock" size={14} color={fg} style={{ opacity: 0.6 }} />
          <AppText variant="small" style={{ color: fg, opacity: 0.7, fontStyle: 'italic' }}>
            Contenu indisponible
          </AppText>
        </View>
      );
    }
    return <LinkifyText text={decryptedBody ?? message.body ?? ''} style={{ color: fg }} />;
  }

  return (
    <View style={[styles.wrap, mine ? styles.wrapMine : styles.wrapTheirs]}>
      {message.reply_to ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voir le message cité"
          onPress={onReplyPress}
          style={[styles.replyPreview, { backgroundColor: mine ? alpha(colors.surface, 0.14) : alpha(colors.primary, 0.08) }]}
        >
          <View style={[styles.replyBar, { backgroundColor: mine ? colors.surface : colors.primary }]} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" weight="700" numberOfLines={1} style={{ color: fg }}>
              {message.reply_to.sender_id === message.sender_id ? 'Réponse à vous-même' : 'En réponse'}
            </AppText>
            <AppText variant="caption" numberOfLines={1} style={{ color: fg, opacity: 0.75 }}>
              {message.reply_to.media_type
                ? `[${message.reply_to.media_type === 'voice' ? 'Message vocal' : message.reply_to.media_type}]`
                : message.reply_to.body ?? ''}
            </AppText>
          </View>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          replyingTo
            ? 'Message cité'
            : message.deleted_for_all
              ? 'Message supprimé'
              : `Message : ${decryptedBody ?? message.body ?? 'contenu'}`
        }
        accessibilityState={{ selected }}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={280}
        style={[
          styles.bubble,
          mine ? styles.bubbleMine : styles.bubbleTheirs,
          selected && styles.bubbleSelected,
          highlight && styles.bubbleHighlight,
        ]}
      >
        {renderContent()}
        <View style={styles.metaRow}>
          <AppText variant="caption" style={{ color: fg, opacity: 0.65 }}>
            {timeAgo(message.created_at)}
          </AppText>
          {encrypted && !decryptError ? (
            <Icon name="Lock" size={11} color={fg} style={{ opacity: 0.6 }} />
          ) : null}
          {showEdited ? (
            <AppText variant="caption" style={{ color: fg, opacity: 0.65, fontStyle: 'italic' }}>
              modifié
            </AppText>
          ) : null}
          {mine ? (
            <Icon name={message.deleted_for_all ? 'Trash2' : 'CheckCheck'} size={13} color={fg} style={{ opacity: 0.7 }} />
          ) : null}
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { maxWidth: '82%', gap: 3 },
  wrapMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  wrapTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.line },
  bubbleSelected: { opacity: 0.7, borderColor: colors.info, borderWidth: 2 },
  bubbleHighlight: { backgroundColor: colors.infoSoft },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end' },
  deletedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  replyPreview: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.sm,
    maxWidth: '95%',
  },
  replyBar: { width: 3, borderRadius: 2 },
});
