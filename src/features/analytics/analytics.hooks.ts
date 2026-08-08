import { useQuery } from '@tanstack/react-query';
import { getProviderStats } from './analytics.service';

export const useProviderStats = () =>
  useQuery({
    queryKey: ['provider-stats'],
    queryFn: getProviderStats,
    refetchInterval: 60000,
  });
