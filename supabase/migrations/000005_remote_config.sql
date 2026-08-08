-- 000005_remote_config.sql
-- Configuration distante de l'application :
--   * app_settings   : identité (nom, slogan, description, contact, logo)
--   * theme_settings : palette (couleurs, dégradé, mode clair/sombre/système)
--   * feature_flags  : activation à distance de fonctionnalités (jamais une mesure de sécurité)
--   * legal_pages    : pages statiques administrables (CGU, confidentialité, FAQ…)
-- Lecture publique pour le client, écriture admin uniquement via RPC auditées.

-- ============================================================================
-- 1. Tables
-- ============================================================================

create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  app_name text not null default 'Niamey Services',
  short_name text not null default 'Niamey Services',
  slogan text not null default 'Vos courses, livraisons et services à Niamey, en toute confiance.',
  description text,
  support_phone text,
  support_email text,
  logo_url text,
  contact_whatsapp text,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.theme_settings (
  id boolean primary key default true check (id),
  mode text not null default 'system' check (mode in ('light','dark','system')),
  primary_color text not null default '#0B5FFF',
  secondary_color text not null default '#7A5AF8',
  accent_color text not null default '#D97706',
  success_color text not null default '#087443',
  danger_color text not null default '#B42318',
  gradient_start text not null default '#0B5FFF',
  gradient_end text not null default '#7A5AF8',
  dark_primary text not null default '#4D8DFF',
  dark_accent text not null default '#F59E0B',
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.feature_flags (
  key text primary key,
  enabled boolean not null default false,
  description text,
  updated_at timestamptz not null default now()
);

create table if not exists public.legal_pages (
  id uuid primary key default gen_random_uuid(),
  slug citext unique not null,
  title text not null,
  content text not null default '',
  status text not null default 'draft' check (status in ('draft','published')),
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 2. Triggers updated_at
-- ============================================================================

create trigger app_settings_updated before update on public.app_settings
  for each row execute function public.set_updated_at();
create trigger theme_settings_updated before update on public.theme_settings
  for each row execute function public.set_updated_at();
create trigger feature_flags_updated before update on public.feature_flags
  for each row execute function public.set_updated_at();
create trigger legal_pages_updated before update on public.legal_pages
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. RLS : lecture publique, écriture admin uniquement (via RPC auditées)
-- ============================================================================

alter table public.app_settings enable row level security;
alter table public.theme_settings enable row level security;
alter table public.feature_flags enable row level security;
alter table public.legal_pages enable row level security;

create policy app_settings_select on public.app_settings for select to authenticated, anon using (true);
create policy app_settings_write on public.app_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy theme_settings_select on public.theme_settings for select to authenticated, anon using (true);
create policy theme_settings_write on public.theme_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy feature_flags_select on public.feature_flags for select to authenticated, anon using (true);
create policy feature_flags_write on public.feature_flags for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy legal_pages_select on public.legal_pages for select to authenticated, anon
  using (status = 'published' or public.is_admin());
create policy legal_pages_write on public.legal_pages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ============================================================================
-- 4. Seed : valeurs par défaut
-- ============================================================================

insert into public.app_settings (id, app_name, short_name, slogan, description, support_phone, support_email)
values (
  true, 'Niamey Services', 'Niamey Services',
  'Vos courses, livraisons et services à Niamey, en toute confiance.',
  'La plateforme de services de proximité à Niamey : livraison, transport de documents, colis, déménagement, courses, commissions et bricolage.',
  '+227 90 00 00 00', 'contact@niamey-services.com'
)
on conflict (id) do nothing;

insert into public.theme_settings (id)
values (true)
on conflict (id) do nothing;

insert into public.feature_flags (key, enabled, description) values
  ('voice_messages', true, 'Messages vocaux dans la messagerie'),
  ('media_upload', true, 'Envoi de photos et documents dans la messagerie'),
  ('wallet', true, 'Portefeuille et versements'),
  ('reviews', true, 'Avis et notation des prestataires'),
  ('promotions', false, 'Promotions et codes de réduction'),
  ('support_chat', true, 'Tickets de support')
on conflict (key) do nothing;

insert into public.legal_pages (slug, title, content, status, sort_order, published_at) values
  ('privacy', 'Politique de confidentialité',
   'Nous collectons les informations nécessaires au fonctionnement de la plateforme : nom, téléphone, adresses de livraison. Vos données ne sont jamais revendues et sont protégées conformément à la réglementation en vigueur au Niger.',
   'published', 1, now()),
  ('terms', 'Conditions générales d''utilisation',
   'Niamey Services met en relation des clients et des prestataires de services. Les tarifs sont convenus avant chaque mission. La plateforme prélève une commission sur les paiements effectués.',
   'published', 2, now()),
  ('refunds', 'Politique de remboursement',
   'En cas d''annulation avant le départ de la mission, le montant est remboursé intégralement. En cas de litige, la plateforme peut proposer un remboursement partiel après examen.',
   'published', 3, now()),
  ('about', 'À propos',
   'Niamey Services est une plateforme locale de mise en relation pour tous vos besoins de livraison, transport et services de proximité à Niamey.',
   'published', 4, now()),
  ('faq', 'Questions fréquentes',
   'Comment créer une demande ? Sélectionnez un service, renseignez le trajet, choisissez une offre de prestataire et confirmez. Comment devenir prestataire ? Postulez depuis votre profil et attendez la vérification de l''équipe.',
   'published', 5, now())
on conflict (slug) do nothing;

-- ============================================================================
-- 5. RPC admin auditées (SECURITY DEFINER, search_path verrouillé)
-- ============================================================================

create or replace function public.admin_update_app_settings(
  p_app_name text default null,
  p_short_name text default null,
  p_slogan text default null,
  p_description text default null,
  p_support_phone text default null,
  p_support_email text default null,
  p_logo_url text default null,
  p_contact_whatsapp text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_old jsonb;
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  select to_jsonb(a) into v_old from public.app_settings a where a.id = true;
  update public.app_settings set
    app_name = coalesce(p_app_name, app_name),
    short_name = coalesce(p_short_name, short_name),
    slogan = coalesce(p_slogan, slogan),
    description = coalesce(p_description, description),
    support_phone = coalesce(p_support_phone, support_phone),
    support_email = coalesce(p_support_email, support_email),
    logo_url = coalesce(p_logo_url, logo_url),
    contact_whatsapp = coalesce(p_contact_whatsapp, contact_whatsapp),
    updated_by = auth.uid()
  where id = true;
  perform public.audit_log('admin_app_settings', 'app_settings', null, jsonb_build_object('before', v_old));
end;
$$;

create or replace function public.admin_update_theme_settings(
  p_mode text default null,
  p_primary_color text default null,
  p_secondary_color text default null,
  p_accent_color text default null,
  p_success_color text default null,
  p_danger_color text default null,
  p_gradient_start text default null,
  p_gradient_end text default null,
  p_dark_primary text default null,
  p_dark_accent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_old jsonb;
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  select to_jsonb(a) into v_old from public.theme_settings a where a.id = true;
  update public.theme_settings set
    mode = coalesce(p_mode, mode),
    primary_color = coalesce(p_primary_color, primary_color),
    secondary_color = coalesce(p_secondary_color, secondary_color),
    accent_color = coalesce(p_accent_color, accent_color),
    success_color = coalesce(p_success_color, success_color),
    danger_color = coalesce(p_danger_color, danger_color),
    gradient_start = coalesce(p_gradient_start, gradient_start),
    gradient_end = coalesce(p_gradient_end, gradient_end),
    dark_primary = coalesce(p_dark_primary, dark_primary),
    dark_accent = coalesce(p_dark_accent, dark_accent),
    updated_by = auth.uid()
  where id = true;
  perform public.audit_log('admin_theme_settings', 'theme_settings', null, jsonb_build_object('before', v_old));
end;
$$;

create or replace function public.admin_set_feature_flag(p_key text, p_enabled boolean, p_description text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  insert into public.feature_flags(key, enabled, description)
  values (p_key, p_enabled, p_description)
  on conflict (key) do update
    set enabled = excluded.enabled,
        description = coalesce(excluded.description, feature_flags.description);
  perform public.audit_log('admin_feature_flag', 'feature_flags', null,
    jsonb_build_object('key', p_key, 'enabled', p_enabled));
end;
$$;

create or replace function public.admin_upsert_legal_page(
  p_page_id uuid default null,
  p_slug text default null,
  p_title text default null,
  p_content text default null,
  p_status text default 'draft',
  p_sort_order integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  if p_status not in ('draft','published') then raise exception 'INVALID_STATUS'; end if;
  if nullif(trim(coalesce(p_slug,'')),'') is null or nullif(trim(coalesce(p_title,'')),'') is null then
    raise exception 'TITLE_SLUG_REQUIRED';
  end if;

  if p_page_id is null then
    insert into public.legal_pages(slug, title, content, status, sort_order, published_at)
    values (p_slug, p_title, coalesce(p_content, ''), p_status, p_sort_order,
            case when p_status = 'published' then now() else null end)
    returning id into v_id;
  else
    update public.legal_pages set
      slug = p_slug,
      title = p_title,
      content = coalesce(p_content, content),
      status = p_status,
      sort_order = p_sort_order,
      published_at = case when p_status = 'published' and published_at is null then now() else published_at end
    where id = p_page_id
    returning id into v_id;
    if v_id is null then raise exception 'PAGE_NOT_FOUND'; end if;
  end if;

  perform public.audit_log('admin_legal_page', 'legal_pages', v_id,
    jsonb_build_object('slug', p_slug, 'status', p_status));
  return v_id;
end;
$$;

create or replace function public.admin_delete_legal_page(p_page_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;
  delete from public.legal_pages where id = p_page_id;
  perform public.audit_log('admin_legal_page_delete', 'legal_pages', p_page_id);
end;
$$;

-- ============================================================================
-- 6. Moindre privilège : RPC admin non exécutables par anon
-- ============================================================================

revoke execute on function public.admin_update_app_settings(text, text, text, text, text, text, text, text) from anon;
revoke execute on function public.admin_update_theme_settings(text, text, text, text, text, text, text, text, text, text) from anon;
revoke execute on function public.admin_set_feature_flag(text, boolean, text) from anon;
revoke execute on function public.admin_upsert_legal_page(uuid, text, text, text, text, integer) from anon;
revoke execute on function public.admin_delete_legal_page(uuid) from anon;
