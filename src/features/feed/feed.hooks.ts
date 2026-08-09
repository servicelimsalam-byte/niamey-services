import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FeedPost } from '@/infrastructure/supabase/types';
import {
  createPost,
  deletePost,
  FEED_PAGE_SIZE,
  listFeed,
  listMyPosts,
  togglePostLike,
} from './feed.service';

export function useFeed() {
  return useInfiniteQuery({
    queryKey: ['feed'],
    queryFn: ({ pageParam }) => listFeed(pageParam as number),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === FEED_PAGE_SIZE ? allPages.length + 1 : undefined,
  });
}

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createPost,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['my-posts'] });
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deletePost,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['my-posts'] });
    },
  });
}

/** Like optimiste : le cache feed est mis à jour immédiatement, invalidé en cas d'erreur. */
export function useTogglePostLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: togglePostLike,
    onMutate: async (postId: string) => {
      await qc.cancelQueries({ queryKey: ['feed'] });
      const previous = qc.getQueriesData({ queryKey: ['feed'] });
      qc.setQueriesData({ queryKey: ['feed'] }, (old: unknown) => {
        const data = old as { pages: FeedPost[][] } | undefined;
        if (!data?.pages) return old;
        return {
          ...data,
          pages: data.pages.map((page) =>
            page.map((p) =>
              p.id === postId
                ? { ...p, liked: !p.liked, like_count: p.like_count + (p.liked ? -1 : 1) }
                : p,
            ),
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _postId, context) => {
      if (context?.previous) {
        for (const [key, value] of context.previous) qc.setQueryData(key, value);
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['feed'] }),
  });
}

export function useMyPosts() {
  return useQuery({ queryKey: ['my-posts'], queryFn: listMyPosts });
}
