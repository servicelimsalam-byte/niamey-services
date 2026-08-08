import { supabase } from '@/infrastructure/supabase/client';
import type { LatestPosition, MissionPosition } from '@/infrastructure/supabase/types';

export async function updateMissionPosition(
  missionId: string,
  latitude: number,
  longitude: number,
  accuracy?: number | null,
): Promise<string | null> {
  const { data, error } = await supabase.rpc('update_mission_position', {
    p_mission_id: missionId,
    p_latitude: latitude,
    p_longitude: longitude,
    p_accuracy: accuracy ?? null,
  });
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function getMissionPosition(missionId: string): Promise<LatestPosition | null> {
  const { data, error } = await supabase.rpc('get_mission_position', {
    p_mission_id: missionId,
  });
  if (error) throw error;
  const rows = (data ?? []) as LatestPosition[];
  return rows[0] ?? null;
}

export function subscribeMissionPositions(
  missionId: string,
  onPosition: (position: MissionPosition) => void,
) {
  const channel = supabase
    .channel(`mission-positions-${missionId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'mission_positions', filter: `mission_id=eq.${missionId}` },
      (payload) => onPosition(payload.new as MissionPosition),
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
