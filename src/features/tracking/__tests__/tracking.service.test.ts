import { supabase } from '@/infrastructure/supabase/client';
import { getMissionPosition, updateMissionPosition } from '../tracking.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('tracking.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('updateMissionPosition appelle la RPC avec les coordonnées', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'pos-1', error: null });
    const id = await updateMissionPosition('m-1', 13.5116, 2.1091, 12);
    expect(id).toBe('pos-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('update_mission_position', {
      p_mission_id: 'm-1',
      p_latitude: 13.5116,
      p_longitude: 2.1091,
      p_accuracy: 12,
    });
  });

  test('updateMissionPosition propage les erreurs', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: new Error('NOT_MISSION_PROVIDER') });
    await expect(updateMissionPosition('m-1', 13.5, 2.1)).rejects.toThrow('NOT_MISSION_PROVIDER');
  });

  test('getMissionPosition retourne la dernière position ou null', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({
      data: [{ latitude: 13.5, longitude: 2.1, accuracy: 5, recorded_at: '2026-01-01T00:00:00Z' }],
      error: null,
    });
    const pos = await getMissionPosition('m-1');
    expect(pos?.latitude).toBe(13.5);
    expect(mockSupabase.rpc).toHaveBeenCalledWith('get_mission_position', { p_mission_id: 'm-1' });

    mockSupabase.rpc.mockResolvedValueOnce({ data: [], error: null });
    await expect(getMissionPosition('m-1')).resolves.toBeNull();
  });
});
