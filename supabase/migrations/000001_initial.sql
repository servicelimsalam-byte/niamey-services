create extension if not exists pgcrypto;
create extension if not exists citext;
create type public.user_role as enum ('customer','provider','admin');
create type public.request_status as enum ('draft','submitted','quoted','accepted','assigned','in_progress','completed','cancelled','disputed');
create type public.payment_status as enum ('pending','authorized','paid','failed','refunded');
create type public.payment_method as enum ('airtel_money','moov_money','cash');
create type public.provider_status as enum ('pending','verified','suspended','rejected');

create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text not null default '', phone text, avatar_url text, role public.user_role not null default 'customer', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.service_categories (id uuid primary key default gen_random_uuid(), name text not null, slug citext unique not null, description text, icon text not null, sort_order integer not null default 0, active boolean not null default true, created_at timestamptz not null default now());
create table public.services (id uuid primary key default gen_random_uuid(), category_id uuid not null references public.service_categories(id), name text not null, slug citext unique not null, description text not null default '', base_price numeric(12,2) not null default 0 check(base_price>=0), active boolean not null default true, created_at timestamptz not null default now());
create table public.provider_profiles (id uuid primary key references public.profiles(id) on delete cascade, status public.provider_status not null default 'pending', vehicle_type text, service_radius_km numeric(6,2), available boolean not null default false, rating numeric(3,2) not null default 0 check(rating between 0 and 5), completed_jobs integer not null default 0 check(completed_jobs>=0), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.addresses (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, label text not null, address_text text not null, latitude double precision, longitude double precision, created_at timestamptz not null default now());
create table public.service_requests (id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.profiles(id), service_id uuid not null references public.services(id), status public.request_status not null default 'draft', pickup_address text not null, dropoff_address text, notes text, scheduled_at timestamptz, quoted_amount numeric(12,2), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.missions (id uuid primary key default gen_random_uuid(), request_id uuid unique not null references public.service_requests(id) on delete cascade, provider_id uuid not null references public.provider_profiles(id), status public.request_status not null default 'assigned', started_at timestamptz, completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.payments (id uuid primary key default gen_random_uuid(), request_id uuid not null references public.service_requests(id), customer_id uuid not null references public.profiles(id), amount numeric(12,2) not null check(amount>=0), method public.payment_method not null, status public.payment_status not null default 'pending', provider_reference text, created_at timestamptz not null default now(), paid_at timestamptz);
create table public.reviews (id uuid primary key default gen_random_uuid(), mission_id uuid not null references public.missions(id) on delete cascade, author_id uuid not null references public.profiles(id), provider_id uuid not null references public.provider_profiles(id), rating integer not null check(rating between 1 and 5), comment text, created_at timestamptz not null default now(), unique(mission_id,author_id));
create table public.messages (id uuid primary key default gen_random_uuid(), mission_id uuid not null references public.missions(id) on delete cascade, sender_id uuid not null references public.profiles(id), body text not null check(length(trim(body))>0), created_at timestamptz not null default now(), read_at timestamptz);
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, title text not null, body text not null, type text not null, data jsonb not null default '{}'::jsonb, read_at timestamptz, created_at timestamptz not null default now());
create table public.support_tickets (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id), subject text not null, description text not null, status text not null default 'open', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.audit_logs (id bigint generated always as identity primary key, actor_id uuid references public.profiles(id), action text not null, entity text not null, entity_id uuid, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());

create index idx_requests_customer on public.service_requests(customer_id,created_at desc);
create index idx_requests_status on public.service_requests(status,created_at desc);
create index idx_missions_provider on public.missions(provider_id,status);
create index idx_messages_mission on public.messages(mission_id,created_at);
create index idx_notifications_user on public.notifications(user_id,created_at desc);

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into public.profiles(id,phone,full_name) values(new.id,new.phone,coalesce(new.raw_user_meta_data->>'full_name','')); return new; end; $$;
drop trigger if exists on_auth_user_created on auth.users; create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end; $$;
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger provider_updated before update on public.provider_profiles for each row execute function public.set_updated_at();
create trigger requests_updated before update on public.service_requests for each row execute function public.set_updated_at();
create trigger missions_updated before update on public.missions for each row execute function public.set_updated_at();
create trigger tickets_updated before update on public.support_tickets for each row execute function public.set_updated_at();

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;
create or replace function public.is_provider() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='provider'); $$;
create or replace function public.accept_mission(p_mission_id uuid) returns uuid language plpgsql security definer set search_path=public as $$ declare result uuid; begin if not public.is_provider() then raise exception 'PROVIDER_REQUIRED'; end if; update public.missions set status='assigned',updated_at=now() where id=p_mission_id and provider_id=auth.uid() returning id into result; if result is null then raise exception 'MISSION_NOT_AVAILABLE'; end if; return result; end; $$;

-- RLS
alter table public.profiles enable row level security;
alter table public.service_categories enable row level security;
alter table public.services enable row level security;
alter table public.provider_profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.service_requests enable row level security;
alter table public.missions enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.audit_logs enable row level security;
create policy profiles_select_own on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy categories_public_select on public.service_categories for select to authenticated,anon using(active=true or public.is_admin());
create policy services_public_select on public.services for select to authenticated,anon using(active=true or public.is_admin());
create policy provider_self_select on public.provider_profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy addresses_own on public.addresses for all to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
create policy requests_customer_select on public.service_requests for select to authenticated using(customer_id=auth.uid() or public.is_admin() or exists(select 1 from public.missions m where m.request_id=id and m.provider_id=auth.uid()));
create policy requests_customer_insert on public.service_requests for insert to authenticated with check(customer_id=auth.uid());
create policy requests_customer_update on public.service_requests for update to authenticated using(customer_id=auth.uid()) with check(customer_id=auth.uid());
create policy missions_participants_select on public.missions for select to authenticated using(provider_id=auth.uid() or exists(select 1 from public.service_requests r where r.id=request_id and r.customer_id=auth.uid()) or public.is_admin());
create policy payments_customer_select on public.payments for select to authenticated using(customer_id=auth.uid() or public.is_admin());
create policy reviews_participant_select on public.reviews for select to authenticated using(author_id=auth.uid() or provider_id=auth.uid() or public.is_admin());
create policy reviews_customer_insert on public.reviews for insert to authenticated with check(author_id=auth.uid());
create policy messages_participant on public.messages for all to authenticated using(sender_id=auth.uid() or exists(select 1 from public.missions m where m.id=mission_id and (m.provider_id=auth.uid() or exists(select 1 from public.service_requests r where r.id=m.request_id and r.customer_id=auth.uid())))) with check(sender_id=auth.uid());
create policy notifications_own on public.notifications for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy tickets_own on public.support_tickets for all to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
create policy audit_admin on public.audit_logs for select to authenticated using(public.is_admin());
