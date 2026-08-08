# Architecture globale

## Couches
1. Presentation: `app/` et `src/shared/ui`.
2. Application: Zustand, React Query et orchestration.
3. Domain features: règles par domaine dans `src/features`.
4. Infrastructure: Supabase, Edge Functions, stockage et fournisseurs.
5. Data/security: PostgreSQL, migrations, RLS, triggers, index et audit.

## Règles de dépendance
Presentation -> Application/Features/Shared. Features -> Infrastructure via services. Shared ne dépend jamais d'un domaine métier. Infrastructure ne dépend jamais des écrans.

## Navigation
Expo Router file-based, layouts composables, typed routes. SDK 56 interdit les imports directs `@react-navigation/*` dans le code applicatif.

## État
React Query pour les données serveur; Zustand pour les états locaux transverses et drafts. Aucun cache serveur critique ne doit être considéré comme source de vérité.

## Sécurité
Auth Supabase + RLS + moindre privilège. Le client ne reçoit qu'une clé publishable. Toute opération privilégiée passe par une fonction serveur/Edge Function avec contrôle d'autorisation.
