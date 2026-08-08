import { supabase } from '@/infrastructure/supabase/client';
import type {
  AdminStats,
  AuditLog,
  Dispute,
  Mission,
  Payout,
  Payment,
  Profile,
  ProviderProfile,
  SupportTicket,
} from '@/infrastructure/supabase/types';

export async function listAllUsers(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function listAllProviderProfiles(): Promise<(ProviderProfile & { profiles?: { id: string; full_name: string; phone: string | null } | null })[]> {
  const { data, error } = await supabase
    .from('provider_profiles')
    .select('*, profiles(id, full_name, phone)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as (ProviderProfile & { profiles?: { id: string; full_name: string; phone: string | null } | null })[];
}

export async function listAllMissions(): Promise<Mission[]> {
  const { data, error } = await supabase
    .from('missions')
    .select(
      '*, service_requests(*, services(id, name, slug, base_price)), provider_profiles(id, profiles(id, full_name))',
    )
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Mission[];
}

export async function listAllPayments(): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('payments')
    .select('*, service_requests(id, pickup_address, dropoff_address), profiles(id, full_name, phone)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Payment[];
}

export async function listAuditLogs(): Promise<AuditLog[]> {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*, profiles(id, full_name)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as AuditLog[];
}

export async function listAllTickets(): Promise<SupportTicket[]> {
  const { data, error } = await supabase
    .from('support_tickets')
    .select('*, profiles(id, full_name, phone)')
    .order('updated_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as SupportTicket[];
}

export async function listAllDisputes(): Promise<Dispute[]> {
  const { data, error } = await supabase
    .from('disputes')
    .select('*, service_requests(id, pickup_address), profiles(id, full_name)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Dispute[];
}

export async function listAllPayouts(): Promise<Payout[]> {
  const { data, error } = await supabase
    .from('payouts')
    .select('*, provider_profiles(id, profiles(id, full_name))')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as Payout[];
}

export async function getAdminStats(): Promise<AdminStats> {
  const { data, error } = await supabase.rpc('admin_stats');
  if (error) throw error;
  return data as AdminStats;
}

export async function adminSetUserRole(userId: string, role: Profile['role']): Promise<void> {
  const { error } = await supabase.rpc('admin_set_user_role', { p_user_id: userId, p_role: role });
  if (error) throw error;
}

export async function adminSetProviderStatus(
  providerId: string,
  status: ProviderProfile['status'],
): Promise<void> {
  const { error } = await supabase.rpc('admin_set_provider_status', {
    p_provider_id: providerId,
    p_status: status,
  });
  if (error) throw error;
}

export async function adminRefundPayment(paymentId: string): Promise<void> {
  const { error } = await supabase.rpc('admin_refund_payment', { p_payment_id: paymentId });
  if (error) throw error;
}

export async function adminCreatePayout(
  providerId: string,
  amount: number,
  method: Payment['method'],
): Promise<void> {
  const { error } = await supabase.rpc('admin_create_payout', {
    p_provider_id: providerId,
    p_amount: amount,
    p_method: method,
  });
  if (error) throw error;
}

export async function adminResolveDispute(
  disputeId: string,
  status: 'resolved' | 'dismissed',
  resolution?: string,
): Promise<void> {
  const { error } = await supabase.rpc('admin_resolve_dispute', {
    p_dispute_id: disputeId,
    p_status: status,
    p_resolution: resolution ?? null,
  });
  if (error) throw error;
}

export async function adminUpdateTicket(ticketId: string, status: string): Promise<void> {
  const { error } = await supabase.rpc('admin_update_ticket', { p_ticket_id: ticketId, p_status: status });
  if (error) throw error;
}

export async function adminNotify(userId: string, title: string, body: string): Promise<void> {
  const { error } = await supabase.rpc('admin_notify', {
    p_user_id: userId,
    p_title: title,
    p_body: body,
  });
  if (error) throw error;
}
