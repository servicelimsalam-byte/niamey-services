import { supabase } from '@/infrastructure/supabase/client';
import {
  deleteSlot,
  listMySlots,
  minuteToLabel,
  parseMinuteInput,
  slotLabel,
  timeToMinute,
  upsertSlot,
} from '../scheduling.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('scheduling.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('listMySlots interroge les créneaux du provider connecté', async () => {
    mockSupabase.__setChain({
      data: [{ id: 's-1', provider_id: 'user-1', day_of_week: 1, start_minute: 480, end_minute: 1080, active: true }],
      error: null,
    });
    const slots = await listMySlots();
    expect(slots).toHaveLength(1);
    expect(mockSupabase.from).toHaveBeenCalledWith('provider_slots');
  });

  test('upsertSlot appelle la RPC avec les minutes', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'slot-1', error: null });
    const id = await upsertSlot({ day: 1, startMinute: 480, endMinute: 1080 });
    expect(id).toBe('slot-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('upsert_provider_slot', {
      p_slot_id: null,
      p_day: 1,
      p_start_minute: 480,
      p_end_minute: 1080,
      p_active: true,
    });
  });

  test('deleteSlot appelle la RPC', async () => {
    mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
    await deleteSlot('slot-1');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('delete_provider_slot', { p_slot_id: 'slot-1' });
  });

  test('helpers de temps', () => {
    expect(timeToMinute(8)).toBe(480);
    expect(timeToMinute(9, 30)).toBe(570);
    expect(minuteToLabel(480)).toBe('08h00');
    expect(parseMinuteInput('09:30')).toBe(570);
    expect(parseMinuteInput('25h00')).toBeNull();
    expect(slotLabel({ day_of_week: 1, start_minute: 480, end_minute: 1080 })).toBe('Lundi · 08h00 → 18h00');
  });
});
