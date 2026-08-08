import { supabase } from '@/infrastructure/supabase/client';
import { createRequest, listMyRequests } from '../request.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

const REQUEST_ROW = {
  id: 'req-1',
  customer_id: 'user-1',
  service_id: 's1',
  status: 'draft',
  pickup_address: 'Rond-point',
  created_at: '2026-08-08T08:00:00Z',
  updated_at: '2026-08-08T08:00:00Z',
};

describe('createRequest', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('creates a draft then submits it via the secure RPC', async () => {
    mockSupabase.__setChain({ data: REQUEST_ROW, error: null });
    mockSupabase.rpc.mockResolvedValueOnce({ data: 'req-1', error: null });

    const result = await createRequest({
      service_id: 's1',
      pickup_address: 'Rond-point',
    });

    expect(result.id).toBe('req-1');
    const insert = mockSupabase.from.mock.calls[0]?.[0];
    expect(insert).toBe('service_requests');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('submit_request', { p_request_id: 'req-1' });
  });

  test('throws AUTH_REQUIRED when no user is signed in', async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    await expect(createRequest({ service_id: 's1', pickup_address: 'x' })).rejects.toThrow(
      'AUTH_REQUIRED',
    );
  });

  test('propagates database errors', async () => {
    mockSupabase.__setChain({ data: null, error: new Error('DB_DOWN') });
    await expect(
      createRequest({ service_id: 's1', pickup_address: 'x' }),
    ).rejects.toThrow('DB_DOWN');
  });
});

describe('listMyRequests', () => {
  test('returns rows for the current user', async () => {
    mockSupabase.__setChain({ data: [REQUEST_ROW], error: null });
    const rows = await listMyRequests();
    expect(rows).toHaveLength(1);
    expect(mockSupabase.from).toHaveBeenCalledWith('service_requests');
  });

  test('returns an empty array when signed out', async () => {
    mockSupabase.auth.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    await expect(listMyRequests()).resolves.toEqual([]);
  });
});
