import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getPublicProvider,
  listMyFavorites,
  listProviderPosts,
  listProviderReviews,
  listTopProviders,
  toggleProviderFavorite,
} from './provider.public.service';

export const useTopProviders = () =>
  useQuery({ queryKey: ['top-providers'], queryFn: listTopProviders });

export function usePublicProvider(id: string | undefined) {
  return useQuery({
    queryKey: ['public-provider', id],
    queryFn: () => getPublicProvider(id as string),
    enabled: Boolean(id),
  });
}

export function useProviderPosts(id: string | undefined) {
  return useQuery({
    queryKey: ['provider-posts', id],
    queryFn: () => listProviderPosts(id as string),
    enabled: Boolean(id),
  });
}

export function useProviderReviews(id: string | undefined) {
  return useQuery({
    queryKey: ['provider-reviews', id],
    queryFn: () => listProviderReviews(id as string),
    enabled: Boolean(id),
  });
}

export const useMyFavorites = () =>
  useQuery({ queryKey: ['my-favorites'], queryFn: listMyFavorites });

export function useToggleProviderFavorite(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => toggleProviderFavorite(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['public-provider', id] });
      qc.invalidateQueries({ queryKey: ['my-favorites'] });
    },
  });
}
