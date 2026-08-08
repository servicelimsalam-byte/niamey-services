-- 000006_admin_catalog.sql
-- L'administrateur gère le catalogue (catégories + services) depuis l'application :
-- policies d'écriture admin sur les tables existantes, sans toucher aux lectures publiques.

-- ============================================================================
-- 1. service_categories : écriture admin uniquement
-- ============================================================================

drop policy if exists categories_admin_insert on public.service_categories;
create policy categories_admin_insert on public.service_categories for insert to authenticated
  with check (public.is_admin());

drop policy if exists categories_admin_update on public.service_categories;
create policy categories_admin_update on public.service_categories for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists categories_admin_delete on public.service_categories;
create policy categories_admin_delete on public.service_categories for delete to authenticated
  using (public.is_admin());

-- ============================================================================
-- 2. services : écriture admin uniquement
-- ============================================================================

drop policy if exists services_admin_insert on public.services;
create policy services_admin_insert on public.services for insert to authenticated
  with check (public.is_admin());

drop policy if exists services_admin_update on public.services;
create policy services_admin_update on public.services for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists services_admin_delete on public.services;
create policy services_admin_delete on public.services for delete to authenticated
  using (public.is_admin());
