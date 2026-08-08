import { useQuery } from '@tanstack/react-query';
import { matchProvidersForRequest } from './matching.service';

export const useMatchedProviders = (requestId: string) =>
  useQuery({
    queryKey: ['matched-providers', requestId],
    queryFn: () => matchProvidersForRequest(requestId),
    enabled: Boolean(requestId),
    refetchInterval: 30000,
  });
