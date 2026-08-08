import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  type FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { Message } from '@/infrastructure/supabase/types';
import { useReplyLoader } from '../messaging.hooks';

export interface ConversationScroll<T extends Message> {
  /** Data d'affichage : du plus récent au plus ancien (FlatList inversée). */
  displayData: T[];
  showNewMessage: boolean;
  setShowNewMessage: (v: boolean) => void;
  highlightId: string | null;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange: () => void;
  scrollToBottom: (animated?: boolean) => void;
  scrollToMessage: (messageId: string) => void;
}

/**
 * Machine à états du scroll d'une conversation.
 *
 * - Position initiale : dernier message visible sans flash (scroll immédiat
 *   non animé dès le premier contenu).
 * - Nouveau message : badge « Nouveau message » si l'utilisateur ne lit pas le
 *   bas de la conversation ; aucune animation forcée.
 * - Reply vers un ancien message : pagination automatique jusqu'au message
 *   cité, puis scroll + surlignage (plus jamais de « Message introuvable »
 *   quand le message n'est simplement pas encore chargé).
 */
export function useConversationScroll<T extends Message>(
  missionId: string | undefined,
  messages: T[],
  listRef: React.RefObject<FlatList<T> | null>,
  markRead: () => void,
  selectionMode: boolean,
): ConversationScroll<T> {
  const { ensureLoaded, registerIndex } = useReplyLoader(missionId);

  const indexMap = useRef<Map<string, number>>(new Map());
  const isNearBottom = useRef(true);
  const firstLoadDone = useRef(false);
  const prevTopId = useRef<string | null>(null);
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const displayData = useMemo(() => [...messages].reverse(), [messages]);

  // Index (position dans la FlatList inversée) par message.
  useEffect(() => {
    indexMap.current.clear();
    displayData.forEach((m, i) => indexMap.current.set(m.id, i));
    registerIndex(indexMap.current);
  }, [displayData, registerIndex]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
      isNearBottom.current = distanceFromBottom < 80;
      if (isNearBottom.current && showNewMessage) setShowNewMessage(false);
    },
    [showNewMessage],
  );

  const scrollToBottom = useCallback(
    (animated = true) => {
      if (displayData.length === 0) return;
      listRef.current?.scrollToIndex({ index: 0, animated });
    },
    [displayData.length, listRef],
  );

  const jumpTo = useCallback(
    (index: number, messageId: string) => {
      listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
      setHighlightId(messageId);
      setTimeout(() => setHighlightId(null), 2400);
    },
    [listRef],
  );

  const scrollToMessage = useCallback(
    async (messageId: string) => {
      const existing = indexMap.current.get(messageId);
      if (existing !== undefined) {
        jumpTo(existing, messageId);
        return;
      }
      if (!missionId) {
        Alert.alert('Message introuvable', 'Le message cité n’est pas chargé.');
        return;
      }
      // Pagination arrière automatique jusqu'au message cité (sans saut visuel).
      const loaded = await ensureLoaded(messageId);
      if (!loaded) {
        Alert.alert('Message introuvable', 'Le message cité n’est pas chargé.');
        return;
      }
      // L'index n'est fiable qu'après le re-render (l'effet reconstruit la map) :
      // on relit la map dans le prochain frame, jamais de « Message introuvable »
      // à cause d'un cache non encore reflété à l'écran.
      requestAnimationFrame(() => {
        const idx = indexMap.current.get(messageId);
        if (idx === undefined) {
          Alert.alert('Message introuvable', 'Le message cité n’est pas chargé.');
          return;
        }
        jumpTo(idx, messageId);
      });
    },
    [missionId, ensureLoaded, jumpTo],
  );

  const onContentSizeChange = useCallback(() => {
    const topId = displayData[0]?.id ?? null;
    if (!firstLoadDone.current && displayData.length > 0) {
      firstLoadDone.current = true;
      prevTopId.current = topId;
      requestAnimationFrame(() => scrollToBottom(false));
      markRead();
      return;
    }
    if (firstLoadDone.current && topId !== prevTopId.current) {
      prevTopId.current = topId;
      if (isNearBottom.current && !selectionMode) {
        requestAnimationFrame(() => scrollToBottom(false));
        markRead();
      } else if (!selectionMode) {
        setShowNewMessage(true);
      }
    }
  }, [displayData, markRead, scrollToBottom, selectionMode]);

  return {
    displayData,
    showNewMessage,
    setShowNewMessage,
    highlightId,
    onScroll,
    onContentSizeChange,
    scrollToBottom,
    scrollToMessage,
  };
}
