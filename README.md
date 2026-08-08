# Niamey Services — production application

Application mobile React Native + Expo SDK 56 pour une marketplace locale de transport, livraison, courrier, déménagement, courses et prestations de services à Niamey.

## Démarrage

1. `npm install`
2. Copier `.env.example` vers `.env` et renseigner les variables Supabase (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`).
3. `npm run typecheck`
4. `npm run lint`
5. `npm test`
6. `npx expo start`

`npm run verify` exécute la validation complète : typecheck + lint + tests.

## Architecture

- `app/` = navigation Expo Router (typed routes) et écrans.
- `src/features/` = domaines métier (services + hooks React Query).
- `src/application/` = état local (Zustand) et orchestration.
- `src/infrastructure/` = client Supabase (clé publishable uniquement).
- `src/shared/` = design system, formatage, statuts, erreurs.
- `supabase/` = migrations versionnées, seed, Edge Functions.
- `supabase/functions/create-payment/` = création de paiement idempotente, côté serveur.

## Modèle de sécurité

- Auth Supabase par SMS (phone OTP). Session chiffrée via `expo-secure-store`.
- **RLS activée sur toutes les tables** ; le client ne détient que la clé publishable.
- Les colonnes sensibles sont révoquées côté client :
  - `profiles.role` (pas d'auto-promotion),
  - `provider_profiles.status / rating / completed_jobs` (pas d'auto-vérification).
- Les mutations sensibles passent par des **RPC `SECURITY DEFINER`** avec `search_path` verrouillé, contrôle d'autorisation, **audit** dans `audit_logs` et **idempotence** :
  - `submit_request`, `cancel_request`, `accept_offer`, `start_mission`, `complete_mission`, `cancel_mission`, `create_review`, `apply_provider`, `set_availability`, `mark_notification_read`, `mark_all_notifications_read`,
  - `admin_set_user_role`, `admin_set_provider_status`, `admin_refund_payment`, `admin_create_payout`, `admin_resolve_dispute`, `admin_update_ticket`, `admin_notify`, `admin_stats`.
- Les RPC sensibles ne sont **pas exécutables par les utilisateurs anonymes** (`revoke execute … from anon`).
- Paiements : Edge Function `create-payment` (service_role injecté par Supabase, jamais commité) — montant déterminé côté serveur, idempotence par index unique partiel `(request_id, provider_reference)`.

## Base de données

Les migrations sont dans `supabase/migrations/` et le seed dans `supabase/seed.sql`.

```bash
npm run supabase:start   # nécessite Docker
npm run supabase:reset
npx supabase functions deploy create-payment --no-verify-jwt
```

> **Note environnement** : la validation des migrations sur une base Supabase locale exige Docker, indisponible sur la machine où ce dépôt a été durci. Les migrations ont fait l'objet d'une revue manuelle rigoureuse (RLS, privilèges, idempotence) ; l'exécution `supabase db reset` reste à faire sur un poste disposant de Docker, idéalement dans un job CI dédié.

## Règle importante

Ce dépôt contient l'implémentation et la documentation de référence. Une mise en production réelle exige encore :
- les comptes de paiement opérationnels (Airtel Money / Moov Money / Orange) et leur webhook de confirmation ;
- les secrets fournisseurs en variables d'environnement (jamais commités) ;
- les tests sur appareils, les certificats et les builds EAS ;
- une validation sécurité finale (auth, RLS, audit).

## Tests

- `src/shared/lib/__tests__` : formatage, erreurs.
- `src/features/*/__tests__` : services mockés (client Supabase simulé), parcours critique demande → offre → mission → complétion.
- `src/application/store/__tests__` : store de brouillon de demande.
- `src/shared/ui/__tests__` : rendu des composants partagés.
