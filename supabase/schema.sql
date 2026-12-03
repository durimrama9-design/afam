-- AFAM · Regjistrimi i biznesit
-- Ekzekutoje një herë në Supabase → SQL Editor → New query → Run.
-- Klientët NUK kanë qasje direkte në databazë: aplikimet ruhen vetëm përmes funksioneve në Vercel
-- (me çelësin service_role). Vetëm adminët (tabela admins) i lexojnë aplikimet dhe letërnjoftimet.

create table if not exists public.applications (
  id          uuid primary key,
  created_at  timestamptz not null default now(),
  status      text not null default 'new' check (status in ('new', 'work', 'done')),
  data        jsonb not null
);
alter table public.applications enable row level security;

create table if not exists public.admins (
  email text primary key check (email = lower(email))
);
alter table public.admins enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

drop policy if exists "admins read applications" on public.applications;
create policy "admins read applications" on public.applications
  for select to authenticated using (public.is_admin());

drop policy if exists "admins update applications" on public.applications;
create policy "admins update applications" on public.applications
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins see themselves" on public.admins;
create policy "admins see themselves" on public.admins
  for select to authenticated using (email = lower(coalesce(auth.jwt() ->> 'email', '')));

-- Ruajtja private e letërnjoftimeve/pasaportave (maksimumi 10 MB, vetëm foto dhe PDF).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ids', 'ids', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admins read ids" on storage.objects;
create policy "admins read ids" on storage.objects
  for select to authenticated using (bucket_id = 'ids' and public.is_admin());

-- ⬇️ Ndrysho emailin me atë me të cilin do të hysh në panel, pastaj ekzekutoje.
insert into public.admins (email) values (lower('EMAILI-YT@gmail.com')) on conflict do nothing;
