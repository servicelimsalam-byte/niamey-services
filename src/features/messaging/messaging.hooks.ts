import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { Message } from '@/infrastructure/supabase/types';
import {
  archiveConversation,
  deleteMessage,
  editMessage,
  getMessages,
  listConversations,
  markConversationRead,
  MESSAGES_PAGE_SIZE,
  searchConversation,
  sendMessage,
  setConversationMuted,
  subscribeConversation,
  type SendMessageInput,
} from './messaging.service';

export const useConversations = () =>
  useQuery({ queryKey: ['conversations'], queryFn: listConversations });

function useConversationRealtime(missionId: string | undefined) {
  const qc = useQueryClient();
  const key = useMemo(() => ['messages', missionId], [missionId]);

  useEffect(() => {
    if (!missionId) return;
    const invalidate = (reason: string) => {
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ['conversations'] });
      void reason;
    };
    const unsubscribe = subscribeConversation(missionId, () => invalidate('message'), () => {
      qc.invalidateQueries({ queryKey: ['mission', missionId] });
    });
    return () => {
      unsubscribe();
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

export const useSearchMessages = (missionId: string | undefined) => {
  const [results, setResults] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  // Retourne les résultats : l'appelant ne doit pas lire `results` juste après
  // l'await (fermeture périmée du render courant). L'état reste disponible pour
  // d'éventuels affichages ultérieurs.
  const search = async (query: string): Promise<Message[]> => {
    if (!missionId || !query.trim()) return [];
    setLoading(true);
    try {
      const found = await searchConversation(missionId, query.trim());
      setResults(found);
      return found;
    } finally {
      setLoading(false);
    }
  };

  return { search, results, loading, reset: () => setResults([]) };
};

export const useSendMessage = (missionId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<SendMessageInput, 'missionId'>) =>
      sendMessage({ ...input, missionId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['messages', missionId] });
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

export const useEditMessage = (missionId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, body }: { messageId: string; body: string }) =>
      editMessage(messageId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['messages', missionId] });
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
};

export const useDeleteMessage = (missionId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, mode }: { messageId: string; mode: 'me' | 'all' }) =>
      deleteMessage(messageId, mode),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['messages', missionId] });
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
