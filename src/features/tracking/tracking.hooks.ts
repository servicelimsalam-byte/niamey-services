import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LatestPosition, MissionPosition } from '@/infrastructure/supabase/types';
import {
  getMissionPosition,
  subscribeMissionPositions,
  updateMissionPosition,
} from './tracking.service';

// Requête simple, SANS subscription : la subscription realtime est gérée par
// useLiveMissionPosition (une seule connexion par écran).
export const useMissionPosition = (missionId: string) =>
  useQuery({
    queryKey: ['mission-position', missionId],
    queryFn: () => getMissionPosition(missionId),
    enabled: Boolean(missionId),
    refetchInterval: 15000,
  });

export const useUpdateMissionPosition = (missionId: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { latitude: number; longitude: number; accuracy?: number | null }) =>
      updateMissionPosition(missionId, input.latitude, input.longitude, input.accuracy ?? null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['mission-position', missionId] });
    },
  });
};

/**
 * Suivi en direct : une seule subscription realtime qui alimente l'état live ET
 * déclenche un refetch de la requête de base. Expose la dernière position et le
 * temps écoulé depuis la dernière mise à jour.
 */
export const useLiveMissionPosition = (missionId: string) => {
  const [live, setLive] = useState<MissionPosition | null>(null);
  const query = useMissionPosition(missionId);
  const qc = useQueryClient();

  const latest = useMemo<LatestPosition | null>(() => {
    if (live) {
      return {
        latitude: live.latitude,
        longitude: live.longitude,
        accuracy: live.accuracy,
        recorded_at: live.recorded_at,
      };
    }
    return query.data ?? null;
  }, [live, query.data]);

  useEffect(() => {
    if (!missionId) return;
    const unsubscribe = subscribeMissionPositions(missionId, (position) => {
      setLive(position);
      void qc.invalidateQueries({ queryKey: ['mission-position', missionId] });
    });
    return () => {
      unsubscribe();
      setLive(null);
    };
  }, [missionId, qc]);

  return { latest, loading: query.isLoading };
};
