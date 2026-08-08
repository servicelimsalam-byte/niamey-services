import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { AppState } from 'react-native';
import type { Message } from '@/infrastructure/supabase/types';
import {
  archiveConversation,
  deleteMessage,
  deleteMessages,
  editMessage,
  getMessages,
  listConversations,
  markConversationRead,
  MESSAGES_PAGE_SIZE,
  sendMessage,
  setConversationMuted,
  subscribeConversation,
  type RealtimeMessagePayload,
  type SendMessageInput,
} from './messaging.service';

export const useConversations = () =>
  useQuery({ queryKey: ['conversations'], queryFn: listConversations });

// ---------------------------------------------------------------------------
// Cache React Query : application directe des événements realtime
// ---------------------------------------------------------------------------

function mergeMessage(existing: Message, incoming: Message): Message {
  // Conserve la citation jointe si le payload realtime ne la fournit pas.
  if (!incoming.reply_to && existing.reply_to) {
    return { ...incoming, reply_to: existing.reply_to };
  }
  return incoming;
}

export function applyRealtimeEvent(
  data: InfiniteData<Message[]> | undefined,
  payload: RealtimeMessagePayload,
): InfiniteData<Message[]> | undefined {
  if (!data) return data;
  const pages = data.pages.map((p) => [...p]);

  if (payload.eventType === 'INSERT') {
    const msg = payload.new;
    const exists = pages.some((p) => p.some((m) => m.id === msg.id));
    if (exists) return data; // déjà inséré (insertion optimiste)
    pages[0] = [msg, ...(pages[0] ?? [])];
  } else if (payload.eventType === 'UPDATE') {
    const msg = payload.new;
    let touched = false;
    for (const page of pages) {
      const i = page.findIndex((m) => m.id === msg.id);
      if (i >= 0) {
        const existing = page[i];
        if (existing) page[i] = mergeMessage(existing, msg);
        else page[i] = msg;
        touched = true;
        break;
      }
    }
    if (!touched) {
      // Mise à jour d'un message non chargé (ex. suppression à distance).
      pages[0] = [mergeMessage({} as Message, msg), ...(pages[0] ?? [])];
    }
  } else if (payload.eventType === 'DELETE') {
    const id = payload.old?.id;
    if (!id) return data;
    for (const page of pages) {
      const i = page.findIndex((m) => m.id === id);
      if (i >= 0) {
        page.splice(i, 1);
        break;
      }
    }
  }
  return { ...data, pages };
}

function appendOlderPage(
  data: InfiniteData<Message[]> | undefined,
  page: Message[],
): InfiniteData<Message[]> | undefined {
  if (!data) return data;
  const seen = new Set<string>(data.pages.flatMap((p) => p.map((m) => m.id)));
  const filtered = page.filter((m) => !seen.has(m.id));
  if (filtered.length === 0) return data;
  return { ...data, pages: [...data.pages, filtered] };
}

function removeFromCache(data: InfiniteData<Message[]> | undefined, ids: Set<string>): InfiniteData<Message[]> | undefined {
  if (!data) return data;
  return { ...data, pages: data.pages.map((p) => p.filter((m) => !ids.has(m.id))) };
}

function useConversationRealtime(missionId: string | undefined) {
  const qc = useQueryClient();
  const key = useMemo(() => ['messages', missionId], [missionId]);

  useEffect(() => {
    if (!missionId) return;

    const handleEvent = (payload: RealtimeMessagePayload) => {
      qc.setQueryData<InfiniteData<Message[]>>(key, (old) => applyRealtimeEvent(old, payload));
      // L'aperçu / compteur non-lus de la liste des conversations change.
      qc.invalidateQueries({ queryKey: ['conversations'] });
    };
    const resync = () => {
      qc.invalidateQueries({ queryKey: key });
    };

    const unsubscribe = subscribeConversation(
      missionId,
      handleEvent,
      () => qc.invalidateQueries({ queryKey: ['mission', missionId] }),
      resync,
    );

    // Resynchronisation au retour en foreground (réseau/événements perdus).
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') resync();
    });

    return () => {
      unsubscribe();
      sub.remove();
    };
  }, [missionId, qc, key]);
}

export const useMessages = (missionId: string | undefined) => {
  const query = useInfiniteQuery({
    queryKey: ['messages', missionId],
    queryFn: ({ pageParam }) => getMessages(missionId as string, pageParam as string | null),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage: Message[]) => {
      if (lastPage.length < MESSAGES_PAGE_SIZE) return undefined;
      return lastPage[lastPage.length - 1]?.created_at ?? undefined;
    },
    enabled: Boolean(missionId),
  });
  useConversationRealtime(missionId);

  // Toutes les pages, ordre chronologique (ancien → récent)
  const allMessages = useMemo(() => {
    const pages = query.data?.pages ?? [];
    return [...pages].reverse().flatMap((p) => [...p].reverse());
  }, [query.data]);

  return { ...query, allMessages };
};

// ---------------------------------------------------------------------------
// Mutations : mise à jour directe du cache (pas d'invalidation complète)
// ---------------------------------------------------------------------------

export const useSendMessage = (missionId: string) => {
  const qc = useQueryClient();
  const key = useMemo(() => ['messages', missionId], [missionId]);
  return useMutation({
    mutationFn: (input: Omit<SendMessageInput, 'missionId'>) =>
      sendMessage({ ...input, missionId }),
    onSuccess: (msg) => {
      if (msg) {
        qc.setQueryData<InfiniteData<Message[]>>(key, (old) =>
          applyRealtimeEvent(old, { eventType: 'INSERT', new: msg, old: null }),
        );
      }
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

export const useEditMessage = (missionId: string) => {
  const qc = useQueryClient();
  const key = useMemo(() => ['messages', missionId], [missionId]);
  return useMutation({
    mutationFn: (input: Parameters<typeof editMessage>[0]) => editMessage(input),
    onSuccess: (msg) => {
      if (msg) {
        qc.setQueryData<InfiniteData<Message[]>>(key, (old) =>
          applyRealtimeEvent(old, { eventType: 'UPDATE', new: msg, old: null }),
        );
      }
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

export const useDeleteMessage = (missionId: string) => {
  const qc = useQueryClient();
  const key = useMemo(() => ['messages', missionId], [missionId]);
  return useMutation({
    mutationFn: ({ messageId, mode }: { messageId: string; mode: 'me' | 'all' }) =>
      deleteMessage(messageId, mode),
    onSuccess: (_d, vars) => {
      qc.setQueryData<InfiniteData<Message[]>>(key, (old) => removeFromCache(old, new Set([vars.messageId])));
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

/** Suppression batch (sélection multiple) — une seule RPC. */
export const useDeleteMessages = (missionId: string) => {
  const qc = useQueryClient();
  const key = useMemo(() => ['messages', missionId], [missionId]);
  return useMutation({
    mutationFn: ({ messageIds, mode }: { messageIds: string[]; mode: 'me' | 'all' }) =>
      deleteMessages(messageIds, mode),
    onSuccess: (_d, vars) => {
      qc.setQueryData<InfiniteData<Message[]>>(key, (old) => removeFromCache(old, new Set(vars.messageIds)));
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

export const useArchiveConversation = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ missionId, archived }: { missionId: string; archived: boolean }) =>
      archiveConversation(missionId, archived),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

export const useMarkConversationRead = (missionId: string) => {
  const qc = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!missionId) return;
    markConversationRead(missionId)
      .catch(() => undefined)
      .finally(() => {
        qc.invalidateQueries({ queryKey: ['conversations'] });
      });
  }, [missionId, qc]);

  const markRead = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  }, [flush]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return markRead;
};

export const useSetConversationMuted = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ missionId, muted }: { missionId: string; muted: boolean }) =>
      setConversationMuted(missionId, muted),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

// ---------------------------------------------------------------------------
// Chargement automatique d'un message cible (reply vers un ancien message)
// ---------------------------------------------------------------------------

export interface ReplyLoader {
  /**
   * Garantit qu'un message cible est chargé dans le cache (pagination arrière
   * automatique). Retourne true si trouvé. Ne retourne PAS d'index : celui-ci
   * n'est fiable qu'après le re-render (l'appelant relit sa map d'index dans
   * un requestAnimationFrame).
   */
  ensureLoaded: (messageId: string) => Promise<boolean>;
  /** Registre l'index courant des messages (position dans la liste affichée). */
  registerIndex: (indexMap: Map<string, number>) => void;
}

export function useReplyLoader(missionId: string | undefined): ReplyLoader {
  const qc = useQueryClient();
  const indexRef = useRef<Map<string, number>>(new Map());
  const busyRef = useRef(false);

  const registerIndex = useCallback((indexMap: Map<string, number>) => {
    indexRef.current = indexMap;
  }, []);

  const ensureLoaded = useCallback(
    async (targetId: string): Promise<boolean> => {
      if (indexRef.current.has(targetId)) return true;
      if (!missionId || busyRef.current) return false;

      busyRef.current = true;
      try {
        const key = ['messages', missionId];
        const data = qc.getQueryData<InfiniteData<Message[]>>(key);
        const all = data ? data.pages.flatMap((p) => p) : [];
        let cursor: string | null = all[all.length - 1]?.created_at ?? null;

        // Pagination arrière jusqu'à trouver le message (max 12 pages).
        for (let i = 0; i < 12; i++) {
          const page = await getMessages(missionId, cursor);
          if (page.length === 0) break;
          qc.setQueryData<InfiniteData<Message[]>>(key, (old) => appendOlderPage(old, page));
          if (page.some((m) => m.id === targetId)) return true;
          cursor = page[page.length - 1]?.created_at ?? null;
          if (page.length < MESSAGES_PAGE_SIZE) break;
        }
        return false;
      } finally {
        busyRef.current = false;
      }
    },
    [missionId, qc],
  );

  return { ensureLoaded, registerIndex };
}

// ---------------------------------------------------------------------------
// Recherche : locale uniquement (les contenus sont chiffrés côté serveur).
// L'écran filtre `decryptedMessages` (voir app/message/[id].tsx).
// ---------------------------------------------------------------------------
