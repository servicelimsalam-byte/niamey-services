import { useQuery } from '@tanstack/react-query';
import { listOffersForRequest } from './mission.service';

export const useOffersForRequest = (requestId: string) =>
  useQuery({
    queryKey: ['request-offers', requestId],
    queryFn: () => listOffersForRequest(requestId),
    enabled: Boolean(requestId),
    refetchInterval: 20000,
  });
