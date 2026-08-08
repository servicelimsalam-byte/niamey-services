import { supabase } from '@/infrastructure/supabase/client';
import type { Payout, Wallet, WalletTransaction } from '@/infrastructure/supabase/types';

export async function getMyWallet(): Promise<Wallet | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from('wallets')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return (data as Wallet) ?? null;
}

export async function listMyTransactions(): Promise<WalletTransaction[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  // La RLS (wallet_tx_own_select) limite déjà aux transactions du portefeuille de l'utilisateur
  const { data, error } = await supabase
    .from('wallet_transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as WalletTransaction[];
}

export async function listMyPayouts(): Promise<Payout[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from('payouts')
    .select('*')
    .eq('provider_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Payout[];
}
