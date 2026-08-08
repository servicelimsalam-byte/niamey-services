import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Payment, Profile, ProviderProfile } from '@/infrastructure/supabase/types';
import {
  adminCreatePayout,
  adminNotify,
  adminRefundPayment,
  adminResolveDispute,
  adminSetProviderStatus,
  adminSetUserRole,
  adminUpdateTicket,
  getAdminStats,
  listAllDisputes,
  listAllMissions,
  listAllPayouts,
  listAllPayments,
  listAllProviderProfiles,
  listAllTickets,
  listAllUsers,
  listAuditLogs,
} from './admin.service';

const ADMIN_KEYS = [
  'admin-users',
  'admin-providers',
  'admin-missions',
  'admin-payments',
  'admin-audit',
  'admin-tickets',
  'admin-disputes',
  'admin-payouts',
  'admin-stats',
];

function useAdminInvalidator() {
  const qc = useQueryClient();
  return () => {
    ADMIN_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  };
}

export const useAdminStats = () =>
  useQuery({ queryKey: ['admin-stats'], queryFn: getAdminStats, refetchInterval: 60000 });

export const useAdminUsers = () =>
  useQuery({ queryKey: ['admin-users'], queryFn: listAllUsers });

export const useAdminProviders = () =>
  useQuery({ queryKey: ['admin-providers'], queryFn: listAllProviderProfiles });

export const useAdminMissions = () =>
  useQuery({ queryKey: ['admin-missions'], queryFn: listAllMissions });

export const useAdminPayments = () =>
  useQuery({ queryKey: ['admin-payments'], queryFn: listAllPayments });

export const useAdminAudit = () =>
  useQuery({ queryKey: ['admin-audit'], queryFn: listAuditLogs });

export const useAdminTickets = () =>
  useQuery({ queryKey: ['admin-tickets'], queryFn: listAllTickets });

export const useAdminDisputes = () =>
  useQuery({ queryKey: ['admin-disputes'], queryFn: listAllDisputes });

export const useAdminPayouts = () =>
  useQuery({ queryKey: ['admin-payouts'], queryFn: listAllPayouts });

export const useAdminSetUserRole = () => {
  const invalidate = useAdminInvalidator();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Profile['role'] }) => adminSetUserRole(userId, role),
    onSuccess: invalidate,
  });
};

export const useAdminSetProviderStatus = () => {
  const invalidate = useAdminInvalidator();
  return useMutation({
    mutationFn: ({ providerId, status }: { providerId: string; status: ProviderProfile['status'] }) =>
      adminSetProviderStatus(providerId, status),
    onSuccess: invalidate,
  });
};

export const useAdminRefundPayment = () => {
  const invalidate = useAdminInvalidator();
  return useMutation({
    mutationFn: ({ paymentId }: { paymentId: string }) => adminRefundPayment(paymentId),
    onSuccess: invalidate,
  });
};

export const useAdminCreatePayout = () => {
  const invalidate = useAdminInvalidator();
  return useMutation({
    mutationFn: ({ providerId, amount, method }: { providerId: string; amount: number; method: Payment['method'] }) =>
      adminCreatePayout(providerId, amount, method),
    onSuccess: invalidate,
  });
};

export const useAdminResolveDispute = () => {
  const invalidate = useAdminInvalidator();
  return useMutation({
    mutationFn: ({
      disputeId,
      status,
      resolution,
    }: {
      disputeId: string;
      status: 'resolved' | 'dismissed';
      resolution?: string;
    }) => adminResolveDispute(disputeId, status, resolution),
    onSuccess: invalidate,
  });
};

export const useAdminUpdateTicket = () => {
  const invalidate = useAdminInvalidator();
  return useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: string }) =>
      adminUpdateTicket(ticketId, status),
    onSuccess: invalidate,
  });
};

export const useAdminNotify = () => {
  const invalidate = useAdminInvalidator();
  return useMutation({
    mutationFn: ({ userId, title, body }: { userId: string; title: string; body: string }) =>
      adminNotify(userId, title, body),
    onSuccess: invalidate,
  });
};
