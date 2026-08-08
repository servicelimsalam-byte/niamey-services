import { useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  acceptOffer,
  cancelMission,
  completeMission,
  createOffer,
  getMission,
  listMessages,
  listOpenRequests,
  listMyMissions,
  listMyOffers,
  sendMessage,
  startMission,
  subscribeMission,
  withdrawOffer,
} from './mission.service';

function useMissionRealtime(missionId: string | undefined, baseKey: string) {
  const qc = useQueryClient();
  // La clé est mémorisée pour éviter de recréer la souscription à chaque rendu
  const queryKey = useMemo(() => [baseKey, missionId], [baseKey, missionId]);
  useEffect(() => {
    if (!missionId) return;
    const refresh = () => {
      qc.invalidateQueries({ queryKey });
    };
    const unsubscribe = subscribeMission(missionId, refresh, () => {
      qc.invalidateQueries({ queryKey: ['mission-messages', missionId] });
    });
    return () => {
      unsubscribe();
    };
  }, [missionId, qc, queryKey]);
}

export const useMyMissions = () => useQuery({ queryKey: ['my-missions'], queryFn: listMyMissions });

export const useMission = (id: string) => {
  const query = useQuery({
    queryKey: ['mission', id],
    queryFn: () => getMission(id),
    enabled: Boolean(id),
  });
  useMissionRealtime(id, 'mission');
  return query;
};

export const useMissionMessages = (missionId: string) =>
  useQuery({
    queryKey: ['mission-messages', missionId],
    queryFn: () => listMessages(missionId),
    enabled: Boolean(missionId),
    refetchInterval: 30000,
  });

export const useOpenRequests = () =>
  useQuery({  queryKey: ['open-requests'],
  queryFn: listOpenRequests });

export const useMyOffers = () => useQuery({ queryKey: ['my-offers'], queryFn: listMyOffers });

export const useCreateOffer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createOffer,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-offers'] });
      qc.invalidateQueries({ queryKey: ['open-requests'] });
    },
  });
};

export const useWithdrawOffer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: withdrawOffer,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-offers'] });
    },
  });
};

export const useAcceptOffer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: acceptOffer,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-requests'] });
      qc.invalidateQueries({ queryKey: ['my-missions'] });
    },
  });
};

export const useStartMission = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: startMission,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-missions'] });
      qc.invalidateQueries({ queryKey: ['mission'] });
    },
  });
};

export const useCancelMission = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: cancelMission,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-missions'] });
      qc.invalidateQueries({ queryKey: ['my-requests'] });
      qc.invalidateQueries({ queryKey: ['mission'] });
    },
  });
};

export const useCompleteMission = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: completeMission,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-missions'] });
      qc.invalidateQueries({ queryKey: ['mission'] });
      qc.invalidateQueries({ queryKey: ['my-wallet'] });
    },
  });
};

export const useSendMessage = (missionId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => sendMessage(missionId, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mission-messages', missionId] });
    },
  });
};
