import { useQuery } from '@tanstack/react-query';
import { getMyWallet, listMyPayouts, listMyTransactions } from './wallet.service';

export const useWallet = () =>
  useQuery({ queryKey: ['my-wallet'], queryFn: getMyWallet });

export const useTransactions = () =>
  useQuery({ queryKey: ['my-transactions'], queryFn: listMyTransactions });

export const useMyPayouts = () =>
  useQuery({ queryKey: ['my-payouts'], queryFn: listMyPayouts });
