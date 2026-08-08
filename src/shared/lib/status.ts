import type { DisputeStatus, OfferStatus, PaymentStatus, PayoutStatus, ProviderStatus, RequestStatus } from '@/infrastructure/supabase/types';

export type Tone = 'info' | 'success' | 'warning' | 'danger';

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  draft: 'Brouillon',
  submitted: 'En attente',
  quoted: 'Devis reçu',
  accepted: 'Acceptée',
  assigned: 'Affectée',
  in_progress: 'En cours',
  completed: 'Terminée',
  cancelled: 'Annulée',
  disputed: 'Litige',
};

export const REQUEST_STATUS_TONES: Record<RequestStatus, Tone> = {
  draft: 'info',
  submitted: 'info',
  quoted: 'warning',
  accepted: 'info',
  assigned: 'info',
  in_progress: 'warning',
  completed: 'success',
  cancelled: 'danger',
  disputed: 'danger',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'En attente',
  authorized: 'Autorisé',
  paid: 'Payé',
  failed: 'Échoué',
  refunded: 'Remboursé',
};

export const PAYMENT_STATUS_TONES: Record<PaymentStatus, Tone> = {
  pending: 'warning',
  authorized: 'info',
  paid: 'success',
  failed: 'danger',
  refunded: 'info',
};

export const PROVIDER_STATUS_LABELS: Record<ProviderStatus, string> = {
  pending: 'En vérification',
  verified: 'Vérifié',
  suspended: 'Suspendu',
  rejected: 'Rejeté',
};

export const PROVIDER_STATUS_TONES: Record<ProviderStatus, Tone> = {
  pending: 'warning',
  verified: 'success',
  suspended: 'danger',
  rejected: 'danger',
};

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  pending: 'En attente',
  accepted: 'Acceptée',
  declined: 'Déclinée',
  withdrawn: 'Retirée',
};

export const OFFER_STATUS_TONES: Record<OfferStatus, Tone> = {
  pending: 'warning',
  accepted: 'success',
  declined: 'danger',
  withdrawn: 'info',
};

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  pending: 'En attente',
  processing: 'En cours',
  paid: 'Payé',
  failed: 'Échoué',
  cancelled: 'Annulé',
};

export const PAYOUT_STATUS_TONES: Record<PayoutStatus, Tone> = {
  pending: 'warning',
  processing: 'info',
  paid: 'success',
  failed: 'danger',
  cancelled: 'info',
};

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  open: 'Ouvert',
  under_review: 'En examen',
  resolved: 'Résolu',
  dismissed: 'Rejeté',
};

export const DISPUTE_STATUS_TONES: Record<DisputeStatus, Tone> = {
  open: 'warning',
  under_review: 'info',
  resolved: 'success',
  dismissed: 'info',
};

export const TICKET_STATUS_LABELS: Record<string, string> = {
  open: 'Ouvert',
  in_progress: 'En cours',
  resolved: 'Résolu',
  closed: 'Fermé',
};

export const TICKET_STATUS_TONES: Record<string, Tone> = {
  open: 'warning',
  in_progress: 'info',
  resolved: 'success',
  closed: 'info',
};

export const MISSION_FLOW: { key: RequestStatus; label: string }[] = [
  { key: 'assigned', label: 'Affectée' },
  { key: 'in_progress', label: 'En cours' },
  { key: 'completed', label: 'Terminée' },
];
