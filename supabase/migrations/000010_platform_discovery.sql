-- 000010_platform_discovery.sql
-- Milestone plateforme nationale : découverte, publications, réputation.
--
-- Ce que cette migration ajoute :
--   * `posts` : publications publiques (réalisation, avant/après, produit,
--     offre, post) — contenu volontairement PUBLIC (vitrine marketplace).
--   * `post_likes` : likes (idempotent par PK).
--   * `provider_favorites` : prestataires favoris d'un client.
--   * Colonnes vitrine sur `provider_profiles` : bio, location, cover_url.
--   * Bucket Storage `post-media` (public par décision produit — les
--     publications sont du contenu public, contrairement aux messages E2EE).
--   * RPC SECURITY DEFINER pour TOUTE lecture inter-utilisateurs :
--     profiles/provider_profiles ont une RLS « self ou admin » (durcissement
--     antérieur) → les vitrines publiques passent par ces fonctions.
--
-- Idempotente : ré-applicable sans erreur.

-- ============================================================================
-- 1. Posts (publications)
-- ============================================================================

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'post'
    check (kind in ('post', 'work', 'before_after', 'product', 'offer')),
  title text,
  body text not null,
  media_url text,
  service_id uuid references public.services(id) on delete set null,
  location text,
  status text not null default 'published'
    check (status in ('published', 'hidden', 'draft')),
  like_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists posts_feed_idx on public.posts (status, created_at desc);
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);

-- RLS posts
alter table public.posts enable row level security;

drop policy if exists posts_select on public.posts;
create policy posts_select on public.posts for select
  using (status = 'published' or author_id = auth.uid() or public.is_admin());

drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (
    author_id = auth.uid()
    and status in ('published', 'draft')
    and (media_url is null or media_url !~ '^https?://')
  );

drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated
  using (author_id = auth.uid() or public.is_admin())
  with check (author_id = auth.uid() or public.is_admin());

drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

-- ============================================================================
-- 2. Likes (idempotent par PK)
-- ============================================================================

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.post_likes enable row level security;

drop policy if exists post_likes_select on public.post_likes;
create policy post_likes_select on public.post_likes for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists post_likes_insert on public.post_likes;
create policy post_likes_insert on public.post_likes for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists post_likes_delete on public.post_likes;
create policy post_likes_delete on public.post_likes for delete to authenticated
  using (user_id = auth.uid());

-- ============================================================================
-- 3. Prestataires favoris
-- ============================================================================

create table if not exists public.provider_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, provider_id)
);

alter table public.provider_favorites enable row level security;

drop policy if exists provider_favorites_select on public.provider_favorites;
create policy provider_favorites_select on public.provider_favorites for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists provider_favorites_insert on public.provider_favorites;
create policy provider_favorites_insert on public.provider_favorites for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists provider_favorites_delete on public.provider_favorites;
create policy provider_favorites_delete on public.provider_favorites for delete to authenticated
  using (user_id = auth.uid());

-- ============================================================================
-- 4. Vitrine prestataire (bio, zone, couverture)
-- ============================================================================

alter table public.provider_profiles
  add column if not exists bio text,
  add column if not exists location text,
  add column if not exists cover_url text;

-- ============================================================================
-- 5. Bucket Storage post-media (contenu PUBLIC par décision produit)
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('post-media', 'post-media', true)
on conflict (id) do nothing;

drop policy if exists post_media_read on storage.objects;
create policy post_media_read on storage.objects for select
  using (bucket_id = 'post-media');

drop policy if exists post_media_write on storage.objects;
create policy post_media_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists post_media_update on storage.objects;
create policy post_media_update on storage.objects for update to authenticated
  using (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists post_media_delete on storage.objects;
create policy post_media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'post-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 6. RPC : like / unlike (idempotent, atomicité du compteur)
-- ============================================================================

create or replace function public.toggle_post_like(p_post_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_liked boolean;
  v_exists boolean;
begin
  if not exists (select 1 from public.posts where id = p_post_id and status = 'published') then
    raise exception 'POST_NOT_FOUND';
  end if;

  select exists(select 1 from public.post_likes where post_id = p_post_id and user_id = auth.uid())
  into v_exists;

  if v_exists then
    delete from public.post_likes where post_id = p_post_id and user_id = auth.uid();
    update public.posts set like_count = greatest(like_count - 1, 0), updated_at = now()
    where id = p_post_id;
    v_liked := false;
  else
    insert into public.post_likes (post_id, user_id)
    values (p_post_id, auth.uid())
    on conflict (post_id, user_id) do nothing;
    update public.posts set like_count = like_count + 1, updated_at = now()
    where id = p_post_id
      and exists (select 1 from public.post_likes pl where pl.post_id = p_post_id and pl.user_id = auth.uid());
    v_liked := true;
  end if;

  return v_liked;
end;
$$;

-- ============================================================================
-- 7. RPC : modération admin (cacher / restaurer), auditée
-- ============================================================================

create or replace function public.moderate_post(p_post_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  if p_status not in ('published', 'hidden') then raise exception 'INVALID_STATUS'; end if;

  select status into v_prev from public.posts where id = p_post_id;
  if v_prev is null then raise exception 'POST_NOT_FOUND'; end if;

  update public.posts set status = p_status, updated_at = now() where id = p_post_id;
  perform public.audit_log('post_moderated', 'posts', p_post_id,
    jsonb_build_object('from', v_prev, 'to', p_status));
end;
$$;

-- ============================================================================
-- 8. RPC : feed paginé (publications publiées + état du like pour l'appelant)
-- ============================================================================

create or replace function public.list_feed(p_page int default 1, p_page_size int default 10)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
  v_offset int := greatest((p_page - 1) * p_page_size, 0);
begin
  if p_page_size not between 1 and 50 then raise exception 'INVALID_PAGE_SIZE'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'kind', p.kind,
    'title', p.title,
    'body', p.body,
    'media_url', p.media_url,
    'location', p.location,
    'created_at', p.created_at,
    'like_count', p.like_count,
    'liked', exists(select 1 from public.post_likes pl where pl.post_id = p.id and pl.user_id = auth.uid()),
    'author_id', p.author_id,
    'author_name', pf.full_name,
    'author_avatar', pf.avatar_url,
    'author_verified', (pp.status = 'verified'),
    'service_name', s.name
  ) order by p.created_at desc), '[]'::jsonb)
  into v_result
  from public.posts p
  join public.profiles pf on pf.id = p.author_id
  left join public.provider_profiles pp on pp.id = p.author_id
  left join public.services s on s.id = p.service_id
  where p.status = 'published'
  order by p.created_at desc
  limit p_page_size offset v_offset;

  return v_result;
end;
$$;

-- ============================================================================
-- 9. RPC : mes publications (auteur, tous statuts)
-- ============================================================================

create or replace function public.list_my_posts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'kind', p.kind,
    'title', p.title,
    'body', p.body,
    'media_url', p.media_url,
    'status', p.status,
    'like_count', p.like_count,
    'created_at', p.created_at,
    'liked', exists(select 1 from public.post_likes pl where pl.post_id = p.id and pl.user_id = auth.uid())
  ) order by p.created_at desc), '[]'::jsonb)
  into v_result
  from public.posts p
  where p.author_id = auth.uid();
  return v_result;
end;
$$;

-- ============================================================================
-- 10. RPC : publications publiques d'un prestataire (portfolio)
-- ============================================================================

create or replace function public.list_provider_posts(p_provider_id uuid, p_limit int default 12)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_limit not between 1 and 50 then raise exception 'INVALID_LIMIT'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'kind', p.kind,
    'title', p.title,
    'body', p.body,
    'media_url', p.media_url,
    'like_count', p.like_count,
    'created_at', p.created_at
  ) order by p.created_at desc), '[]'::jsonb)
  into v_result
  from public.posts p
  where p.author_id = p_provider_id and p.status = 'published'
  limit p_limit;
  return v_result;
end;
$$;

-- ============================================================================
-- 11. RPC : profil public prestataire (vitrine complète)
-- ============================================================================

create or replace function public.provider_public_profile(p_provider_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object(
    'id', pf.id,
    'full_name', pf.full_name,
    'avatar_url', pf.avatar_url,
    'created_at', pf.created_at,
    'is_provider', (pp.id is not null),
    'provider', case when pp.id is not null then jsonb_build_object(
      'status', pp.status,
      'verified', (pp.status = 'verified'),
      'rating', pp.rating,
      'completed_jobs', pp.completed_jobs,
      'available', pp.available,
      'vehicle_type', pp.vehicle_type,
      'service_radius_km', pp.service_radius_km,
      'bio', pp.bio,
      'location', pp.location,
      'cover_url', pp.cover_url
    ) else null end,
    'counts', jsonb_build_object(
      'posts', (select count(*)::int from public.posts p where p.author_id = pf.id and p.status = 'published'),
      'favorites', (select count(*)::int from public.provider_favorites f where f.provider_id = pf.id),
      'reviews', (select count(*)::int from public.reviews r where r.provider_id = pf.id)
    ),
    'favorited', exists(
      select 1 from public.provider_favorites f
      where f.provider_id = pf.id and f.user_id = auth.uid()
    )
  )
  into v_result
  from public.profiles pf
  left join public.provider_profiles pp on pp.id = pf.id
  where pf.id = p_provider_id;

  if v_result is null then raise exception 'PROVIDER_NOT_FOUND'; end if;
  return v_result;
end;
$$;

-- ============================================================================
-- 12. RPC : avis publics d'un prestataire
-- ============================================================================

create or replace function public.provider_public_reviews(p_provider_id uuid, p_limit int default 10)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_limit not between 1 and 50 then raise exception 'INVALID_LIMIT'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'author_name', pf.full_name,
    'rating', r.rating,
    'comment', r.comment,
    'created_at', r.created_at
  ) order by r.created_at desc), '[]'::jsonb)
  into v_result
  from public.reviews r
  join public.profiles pf on pf.id = r.author_id
  where r.provider_id = p_provider_id
  limit p_limit;
  return v_result;
end;
$$;

-- ============================================================================
-- 13. RPC : prestataires populaires (accueil)
-- ============================================================================

create or replace function public.top_providers(p_limit int default 6)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if p_limit not between 1 and 20 then raise exception 'INVALID_LIMIT'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pf.id,
    'full_name', pf.full_name,
    'avatar_url', pf.avatar_url,
    'location', pp.location,
    'rating', pp.rating,
    'completed_jobs', pp.completed_jobs,
    'verified', (pp.status = 'verified'),
    'available', pp.available
  ) order by pp.rating desc, pp.completed_jobs desc), '[]'::jsonb)
  into v_result
  from public.provider_profiles pp
  join public.profiles pf on pf.id = pp.id
  where pp.status = 'verified' and pp.available = true
  limit p_limit;
  return v_result;
end;
$$;

-- ============================================================================
-- 14. RPC : recherche plateforme (prestataires + services + publications)
-- ============================================================================

create or replace function public.search_platform(p_query text, p_limit int default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_query text := coalesce(trim(p_query), '');
  v_result jsonb;
begin
  if v_query = '' then
    return '[]'::jsonb;
  end if;
  if p_limit not between 1 and 50 then raise exception 'INVALID_LIMIT'; end if;

  select coalesce(jsonb_agg(item order by item->>'rank' asc nulls last, item->>'title' asc), '[]'::jsonb)
  into v_result
  from (
    -- Prestataires vérifiés (puis en cours), jamais suspendus
    select jsonb_build_object(
      'kind', 'provider',
      'id', pf.id::text,
      'rank', case when pp.status = 'verified' then 0 else 1 end,
      'title', pf.full_name,
      'subtitle', coalesce(pp.location, pp.bio, 'Prestataire vérifié'),
      'meta', jsonb_build_object(
        'avatar_url', pf.avatar_url,
        'rating', pp.rating,
        'completed_jobs', pp.completed_jobs,
        'verified', (pp.status = 'verified'),
        'location', pp.location
      )
    ) as item
    from public.profiles pf
    join public.provider_profiles pp on pp.id = pf.id
    where pf.role = 'provider'
      and pp.status in ('verified', 'pending')
      and (pf.full_name ilike '%' || v_query || '%'
           or coalesce(pp.bio, '') ilike '%' || v_query || '%'
           or coalesce(pp.location, '') ilike '%' || v_query || '%')

    union all

    select jsonb_build_object(
      'kind', 'service',
      'id', s.id::text,
      'rank', case when s.name ilike v_query || '%' then 0 else 1 end,
      'title', s.name,
      'subtitle', s.description,
      'meta', jsonb_build_object('slug', s.slug, 'base_price', s.base_price)
    )
    from public.services s
    where s.active = true
      and (s.name ilike '%' || v_query || '%' or s.description ilike '%' || v_query || '%')

    union all

    select jsonb_build_object(
      'kind', 'post',
      'id', p.id::text,
      'rank', case when coalesce(p.title, '') ilike v_query || '%' then 0 else 1 end,
      'title', coalesce(p.title, left(p.body, 48)),
      'subtitle', left(p.body, 120),
      'meta', jsonb_build_object(
        'media_url', p.media_url,
        'created_at', p.created_at,
        'author_name', pf.full_name
      )
    )
    from public.posts p
    join public.profiles pf on pf.id = p.author_id
    where p.status = 'published'
      and (coalesce(p.title, '') ilike '%' || v_query || '%' or p.body ilike '%' || v_query || '%')
  ) items
  limit p_limit;

  return v_result;
end;
$$;

-- ============================================================================
-- 15. RPC : mes prestataires favoris (liste, pour le profil compte)
-- ============================================================================

create or replace function public.list_my_favorites()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'provider_id', pf.id,
    'full_name', pf.full_name,
    'avatar_url', pf.avatar_url,
    'location', pp.location,
    'rating', pp.rating,
    'verified', (pp.status = 'verified'),
    'created_at', f.created_at
  ) order by f.created_at desc), '[]'::jsonb)
  into v_result
  from public.provider_favorites f
  join public.profiles pf on pf.id = f.provider_id
  left join public.provider_profiles pp on pp.id = f.provider_id
  where f.user_id = auth.uid();
  return v_result;
end;
$$;

-- ============================================================================
-- 16. Moindre privilège
-- ============================================================================

revoke execute on function public.toggle_post_like(uuid) from public;
revoke execute on function public.moderate_post(uuid, text) from public;
revoke execute on function public.list_feed(int, int) from public;
revoke execute on function public.list_my_posts() from public;
revoke execute on function public.list_provider_posts(uuid, int) from public;
revoke execute on function public.provider_public_profile(uuid) from public;
revoke execute on function public.provider_public_reviews(uuid, int) from public;
revoke execute on function public.top_providers(int) from public;
revoke execute on function public.search_platform(text, int) from public;
revoke execute on function public.list_my_favorites() from public;

grant execute on function public.toggle_post_like(uuid) to authenticated;
grant execute on function public.list_my_favorites() to authenticated;
grant execute on function public.moderate_post(uuid, text) to authenticated;
grant execute on function public.list_feed(int, int) to authenticated, anon;
grant execute on function public.list_my_posts() to authenticated;
grant execute on function public.list_provider_posts(uuid, int) to authenticated, anon;
grant execute on function public.provider_public_profile(uuid) to authenticated, anon;
grant execute on function public.provider_public_reviews(uuid, int) to authenticated, anon;
grant execute on function public.top_providers(int) to authenticated, anon;
grant execute on function public.search_platform(text, int) to authenticated, anon;
