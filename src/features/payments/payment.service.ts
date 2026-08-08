import { supabase } from '@/infrastructure/supabase/client';
import { uuid } from '@/shared/lib/uuid';
import type { Payment, PaymentMethod } from '@/infrastructure/supabase/types';

export type { PaymentMethod };

export type PaymentInitResult = {
  payment_id: string;
  reference: string;
  status: string;
};

export async function initiatePayment(
  requestId: string,
  method: PaymentMethod,
): Promise<PaymentInitResult> {
  // Le montant est calculé côté serveur par l'Edge Function (quoted_amount ou prix du service)
  const idempotencyKey = uuid();
  const { data, error } = await supabase.functions.invoke('create-payment', {
    body: { requestId, method, idempotencyKey },
  });
  if (error) throw error;
  return data as PaymentInitResult;
}

export async function listMyPayments(): Promise<Payment[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('payments')
    .select('*, service_requests(id, pickup_address, dropoff_address)')
    .eq('customer_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Payment[];
}
