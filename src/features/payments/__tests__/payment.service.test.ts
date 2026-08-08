import { supabase } from '@/infrastructure/supabase/client';
import { initiatePayment } from '../payment.service';

jest.mock('@/infrastructure/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- require requis par la factory jest.mock
  const { buildSupabaseMock } = require('../../../test-utils/supabaseMock');
  return { supabase: buildSupabaseMock() };
});

const mockSupabase = supabase as unknown as ReturnType<
  typeof import('../../../test-utils/supabaseMock').buildSupabaseMock
>;

describe('initiatePayment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('invokes the create-payment edge function with an idempotency key, sans montant client', async () => {
    mockSupabase.functions.invoke.mockResolvedValueOnce({
      data: { payment_id: 'p-1', reference: 'key-1234567890', status: 'pending' },
      error: null,
    });

    const result = await initiatePayment('req-1', 'airtel_money');

    expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('create-payment', {
      body: expect.objectContaining({ requestId: 'req-1', method: 'airtel_money' }),
    });
    const body = mockSupabase.functions.invoke.mock.calls[0]?.[1]?.body as { idempotencyKey: string; amount?: number };
    expect(body.idempotencyKey.length).toBeGreaterThanOrEqual(8);
    expect(body.amount).toBeUndefined();
    expect(result).toEqual({ payment_id: 'p-1', reference: 'key-1234567890', status: 'pending' });
  });

  test('throws when the edge function returns an error', async () => {
    mockSupabase.functions.invoke.mockResolvedValueOnce({
      data: null,
      error: new Error('INVALID_STATUS'),
    });
    await expect(initiatePayment('req-1', 'cash')).rejects.toThrow('INVALID_STATUS');
  });
});
