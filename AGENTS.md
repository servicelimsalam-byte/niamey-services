# CONTRAT D'INGÉNIERIE — À RESPECTER PAR TOUT AGENT

Tu es responsable d'un produit de production. Tu dois modifier le dépôt, exécuter les commandes et vérifier le résultat. La création de fichiers n'est jamais une preuve d'achèvement.

## Interdictions
- pas de placeholder pour une fonctionnalité demandée;
- pas d'emoji comme icône d'interface;
- pas de secrets dans le client;
- pas de table Supabase exposée sans RLS;
- pas de logique métier importante dans les écrans;
- pas de `any` sans justification documentée;
- pas de TODO utilisé pour repousser une fonctionnalité exigée;
- pas de navigation cassée;
- pas de données mock utilisées à la place de Supabase dans les flux de production.

## Definition of Done
Pour chaque fonctionnalité: schéma DB/migration si nécessaire, RLS, services, hooks, validation, états loading/error/empty/success, écran, navigation, accessibilité, tests et documentation. Ensuite `npm run verify` doit passer.

## SDK
Le projet cible Expo SDK 56. Dans le code applicatif, ne pas importer `@react-navigation/*`; utiliser les APIs Expo Router compatibles SDK 56.

## Base de données
Toute modification SQL doit être une migration versionnée. RLS doit être explicite. Les fonctions SECURITY DEFINER doivent définir un `search_path` sûr et limiter leurs privilèges.

## UI
Toutes les surfaces doivent respecter Safe Area, le design system, les vrais composants d'icônes et les états d'erreur. Les boutons doivent avoir des labels explicites et des états disabled/loading.
