import { supabase } from '@/infrastructure/supabase/client';
import type { SupportTicket } from '@/infrastructure/supabase/types';

export async function listMyTickets(): Promise<SupportTicket[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as SupportTicket[];
}

export async function createTicket(input: {
  subject: string;
  description: string;
}): Promise<SupportTicket> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('AUTH_REQUIRED');
  const { data, error } = await supabase
    .from('support_tickets')
    .insert({ user_id: user.id, subject: input.subject, description: input.description })
    .select()
    .single();
  if (error) throw error;
  return data as SupportTicket;
}
