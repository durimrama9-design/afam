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

-- ── Pa çelës sekret: faqja përdor vetëm çelësin publik (anon). ──
-- Klientët mund vetëm të NGARKOJNË letërnjoftime në bucket "ids" (jo t'i lexojnë, jo t'i mbishkruajnë).
drop policy if exists "public upload ids" on storage.objects;
create policy "public upload ids" on storage.objects for insert to anon
  with check (bucket_id = 'ids' and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/(owners_1?[0-9]|dir)\.(jpg|png|webp|heic|heif|pdf)$');

-- Liston skedarët e ngarkuar për një aplikim (vetëm emri, lloji dhe madhësia).
create or replace function public.app_files(p_app uuid)
returns table (name text, mimetype text, size bigint)
language sql stable security definer set search_path = public, storage as $$
  select substring(o.name from 38), o.metadata ->> 'mimetype', (o.metadata ->> 'size')::bigint
  from storage.objects o where o.bucket_id = 'ids' and o.name like p_app::text || '/%';
$$;

-- Ruan një aplikim të ri (vetëm nëse letërnjoftimi i pronarit të parë është ngarkuar).
create or replace function public.submit_application(p_id uuid, p_data jsonb)
returns table (id uuid, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if coalesce(p_data ->> 'name', '') = '' or jsonb_array_length(coalesce(p_data -> 'owners', '[]'::jsonb)) = 0 then
    raise exception 'invalid application';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'ids' and o.name like p_id::text || '/owners_0.%') then
    raise exception 'owner ID missing';
  end if;
  if (select count(*) from public.applications a where a.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many';
  end if;
  return query insert into public.applications as a (id, data, status) values (p_id, p_data, 'new') returning a.id, a.created_at;
end $$;

revoke all on function public.app_files(uuid) from public;
revoke all on function public.submit_application(uuid, jsonb) from public;
grant execute on function public.app_files(uuid) to anon;
grant execute on function public.submit_application(uuid, jsonb) to anon;
