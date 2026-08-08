export const ERROR_MESSAGES: Record<string, string> = {
  AUTH_REQUIRED: 'Vous devez être connecté.',
  REQUEST_NOT_FOUND: 'Demande introuvable.',
  NOT_OWNER: 'Cette action ne vous est pas autorisée.',
  INVALID_STATUS: 'État actuel incompatible avec cette action.',
  PICKUP_REQUIRED: 'Le point de départ est obligatoire.',
  OFFER_NOT_FOUND: 'Offre introuvable.',
  OFFER_NOT_AVAILABLE: "Cette offre n'est plus disponible.",
  ALREADY_ASSIGNED: 'Cette demande a déjà une mission affectée.',
  MISSION_NOT_FOUND: 'Mission introuvable.',
  MISSION_NOT_AVAILABLE: 'Mission non disponible.',
  NOT_ASSIGNED: 'Cette mission ne vous est pas affectée.',
  PROVIDER_REQUIRED: 'Compte prestataire requis.',
  PROVIDER_NOT_VERIFIED: 'Votre compte prestataire doit être vérifié.',
  MISSION_NOT_COMPLETED: 'La mission doit être terminée pour cette action.',
  INVALID_RATING: 'La note doit être comprise entre 1 et 5.',
  REVIEWER_NOT_ALLOWED: 'Seul le client de la mission peut laisser un avis.',
  ALREADY_COMPLETED: 'Cette opération a déjà été effectuée.',
  ADMIN_REQUIRED: 'Droits administrateur requis.',
  INVALID_AMOUNT: 'Montant invalide.',
  WALLET_NOT_FOUND: 'Portefeuille introuvable.',
  INSUFFICIENT_BALANCE: 'Solde insuffisant.',
  INVALID_STATUS_CHANGE: 'Changement d’état non autorisé.',
  'User already registered': 'Ce numéro est déjà enregistré.',
  'Invalid login credentials': 'Numéro ou code invalide.',
  'Signup requires a valid password': 'Création de compte impossible.',
};

export function getErrorMessage(error: unknown, fallback = 'Une erreur est survenue.'): string {
  if (!error) return fallback;
  if (typeof error === 'string') return ERROR_MESSAGES[error] ?? error;
  const msg =
    (error as { message?: string }).message ??
    (error as { error_description?: string }).error_description ??
    '';
  return ERROR_MESSAGES[msg] ?? msg ?? fallback;
}
