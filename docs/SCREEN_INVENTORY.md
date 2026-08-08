# Inventaire des écrans

Tous les écrans listés sont implémentés avec : UI design system, Safe Area, états loading/error/empty, validation, accessibilité (labels, roles), navigation typée et services Supabase réels.

## Client

- `app/(tabs)/index.tsx` — Accueil : hero, services du catalogue (données réelles), étapes, accès rôle (prestataire/admin).
- `app/(tabs)/services.tsx` — Catégories du catalogue.
- `app/(tabs)/missions.tsx` — Demandes + missions actives, statuts en temps réel, annulation.
- `app/(tabs)/messages.tsx` — Conversations (missions) vers le détail.
- `app/(tabs)/profile.tsx` — Profil, menu, rôle, déconnexion.
- `app/auth/sign-in.tsx` — Connexion SMS (validation + erreurs).
- `app/auth/verify.tsx` — Code OTP, renvoi.
- `app/service/[slug].tsx` — Catégorie dynamique : prestations et prix réels, sélection vers la demande.
- `app/request/new.tsx` — Sélection prestation (catalogue réel).
- `app/request/addresses.tsx` — Itinéraire (adresses enregistrées, validation, planification).
- `app/request/review.tsx` — Récapitulatif, estimation, choix du paiement, soumission sécurisée.
- `app/request/confirmation.tsx` — Confirmation.
- `app/request/[id].tsx` — Détail de demande + offres reçues + acceptation.
- `app/mission/[id].tsx` — Suivi mission : timeline, messagerie temps réel, actions par rôle, avis.
- `app/addresses.tsx` — Carnet d'adresses (CRUD réel).
- `app/payments.tsx` — Moyens acceptés + historique des paiements.
- `app/security.tsx` — Changement de téléphone (OTP), déconnexion.
- `app/support.tsx` — Tickets d'assistance (création + suivi).
- `app/notifications.tsx` — Centre de notifications (realtime, lectures).
- `app/wallet.tsx` — Solde, transactions, versements.
- `app/reviews.tsx` — Mes avis.
- `app/settings.tsx` — Édition du profil.

## Prestataire

- `app/provider/index.tsx` — Dashboard : statut, stats, disponibilité, menu.
- `app/provider/jobs.tsx` — Demandes ouvertes, création/retrait d'offres.
- `app/provider/earnings.tsx` — Revenus : solde, transactions, versements.
- `app/provider/availability.tsx` — Disponibilité, véhicule, rayon.
- `app/provider/profile.tsx` — Profil et statistiques.
- `app/provider/support.tsx` — Support dédié.

## Administration

- `app/admin/index.tsx` — Dashboard (stats RPC admin + navigation).
- `app/admin/users.tsx` — Utilisateurs et rôles (audité).
- `app/admin/providers.tsx` — Prestataires (vérification/suspension/rejet, audité).
- `app/admin/verification.tsx` — File de vérifications en attente.
- `app/admin/missions.tsx` — Toutes les missions.
- `app/admin/payments.tsx` — Paiements + remboursement (audité).
- `app/admin/refunds.tsx` — Remboursables et historique.
- `app/admin/payouts.tsx` — Création de versements (débit portefeuille, audité).
- `app/admin/disputes.tsx` — Litiges + résolution (audité).
- `app/admin/support.tsx` — Tickets + changement d'état (audité).
- `app/admin/notifications.tsx` — Envoi d'une notification à un utilisateur (audité).
- `app/admin/audit.tsx` — Journal d'audit.
- `app/admin/analytics.tsx` — Indicateurs (RPC admin_stats).
- `app/admin/settings.tsx` — Paramètres plateforme.
