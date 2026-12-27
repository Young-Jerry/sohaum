-- Run with the Supabase SQL editor or supabase db push.
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  account_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- A profile exists only while the account has administrator access.
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = auth.uid());
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated, service_role;

create table public.media_files (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (bucket in ('public-media','private-documents')),
  path text not null,
  name text not null,
  mime text not null check (mime in ('application/pdf','image/jpeg','image/png','image/webp')),
  size bigint not null check (size between 1 and 20971520),
  visibility text not null check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bucket,path),
  check ((bucket = 'public-media' and visibility = 'public') or
         (bucket = 'private-documents' and visibility = 'private'))
);
create table public.research_papers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  subtitle text not null default '',
  abstract text not null default '',
  description text not null default '',
  category text not null default 'Research',
  author text not null default '',
  publication_date date,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  visibility text not null default 'private' check (visibility in ('public','private')),
  file_id uuid references public.media_files(id) on delete restrict,
  external_url text not null default '',
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  author text not null default '',
  category text not null default 'Literature',
  cover_id uuid references public.media_files(id) on delete restrict,
  reading_status text not null default 'planned' check (reading_status in ('completed','reading','planned')),
  date_started date,
  date_completed date,
  notes text not null default '',
  rating numeric(2,1) check (rating between 0 and 5),
  visibility text not null default 'private' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (date_completed is null or date_started is null or date_completed >= date_started)
);
create table public.essays (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  subtitle text not null default '',
  content text not null default '',
  category text not null default 'Literature',
  cover_id uuid references public.media_files(id) on delete restrict,
  publication_date date,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  visibility text not null default 'private' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  date date not null,
  category text not null default 'Research',
  image_id uuid references public.media_files(id) on delete restrict,
  visibility text not null default 'private' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.social_links (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  url text not null check (url ~* '^(https?://|mailto:)'),
  visibility text not null default 'private' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.site_settings (
  id text primary key check (id = 'site'),
  biography jsonb not null default '{}'::jsonb check (jsonb_typeof(biography) = 'object'),
  contact_email text not null default '',
  introduction text not null default 'A personal archive of research, writing and reading across disciplines.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.site_settings(id) values ('site');
insert into public.essays(title, category, status, visibility)
values ('A Heretic''s Fancy', 'Literature', 'draft', 'private');

create index research_public_idx on public.research_papers(status,visibility,publication_date desc);
create index research_category_idx on public.research_papers(category);
create index books_public_idx on public.books(visibility,category);
create index essays_public_idx on public.essays(status,visibility,publication_date desc);
create index timeline_public_idx on public.timeline_events(visibility,date desc);
create index media_visibility_idx on public.media_files(visibility);

create function private.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
do $$ declare t text; begin
  foreach t in array array['profiles','media_files','research_papers','books','essays','timeline_events','social_links','site_settings'] loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Profiles cannot be edited from the browser. Only the privileged membership functions manage them.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
create policy profiles_read on public.profiles for select to authenticated using (private.is_admin());

do $$ declare t text; begin
  foreach t in array array['media_files','research_papers','books','essays','timeline_events','social_links','site_settings'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy admin_manage on public.%I for all to authenticated using (private.is_admin()) with check (private.is_admin())', t);
  end loop;
end $$;
create policy public_research on public.research_papers for select to anon, authenticated using (status = 'published' and visibility = 'public');
create policy public_essays on public.essays for select to anon, authenticated using (status = 'published' and visibility = 'public');
create policy public_books on public.books for select to anon, authenticated using (visibility = 'public');
create policy public_timeline on public.timeline_events for select to anon, authenticated using (visibility = 'public');
create policy public_socials on public.social_links for select to anon, authenticated using (visibility = 'public');
create policy public_media_metadata on public.media_files for select to anon, authenticated using (visibility = 'public');
create policy public_settings on public.site_settings for select to anon, authenticated using (true);

-- A public record may never reference a private file. Covers must be images.
create function private.validate_media_reference() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ref uuid; media public.media_files; is_cover boolean := false;
begin
  if tg_table_name = 'research_papers' then ref := new.file_id;
  elsif tg_table_name = 'timeline_events' then ref := new.image_id; is_cover := true;
  else ref := new.cover_id; is_cover := true;
  end if;
  if ref is null then return new; end if;
  select * into media from public.media_files where id = ref;
  if not found then raise exception 'Media file does not exist'; end if;
  if is_cover and media.mime not in ('image/jpeg','image/png','image/webp') then
    raise exception 'An image is required';
  end if;
  if new.visibility = 'public' and media.visibility <> 'public' then
    raise exception 'Public records require public media';
  end if;
  return new;
end $$;
create trigger research_media before insert or update on public.research_papers for each row execute function private.validate_media_reference();
create trigger book_media before insert or update on public.books for each row execute function private.validate_media_reference();
create trigger essay_media before insert or update on public.essays for each row execute function private.validate_media_reference();
create trigger timeline_media before insert or update on public.timeline_events for each row execute function private.validate_media_reference();
-- Storage identity and visibility are immutable after creation.
create function private.immutable_media() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.bucket, new.path, new.visibility, new.mime, new.size) is distinct from
     (old.bucket, old.path, old.visibility, old.mime, old.size) then
    raise exception 'Upload a new file to change its storage identity';
  end if;
  return new;
end $$;
create trigger immutable_media before update on public.media_files for each row execute function private.immutable_media();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('public-media','public-media',true,20971520,array['application/pdf','image/jpeg','image/png','image/webp']),
       ('private-documents','private-documents',false,20971520,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
create policy archive_admin_storage on storage.objects for all to authenticated
using (bucket_id in ('public-media','private-documents') and private.is_admin())
with check (bucket_id in ('public-media','private-documents') and private.is_admin());
-- Public bucket objects are served by their public URL. Private objects have no public read policy.

-- Membership changes are serialized. Only the server-side service role may call these.
create function public.add_archive_admin(actor uuid, target uuid, target_email text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(72846109);
  if not exists(select 1 from public.profiles where id = actor) then raise exception 'Administrator access required'; end if;
  insert into public.profiles(id,email,account_created_at)
    select id,target_email,created_at from auth.users where id = target
    on conflict (id) do nothing;
  if not found and not exists(select 1 from public.profiles where id = target) then
    raise exception 'Auth account not found';
  end if;
end $$;
create function public.remove_archive_admin(actor uuid, target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(72846109);
  if not exists(select 1 from public.profiles where id = actor) then raise exception 'Administrator access required'; end if;
  if actor = target then raise exception 'You cannot remove your own access'; end if;
  if (select count(*) from public.profiles) <= 1 then raise exception 'Cannot remove the final administrator'; end if;
  delete from public.profiles where id = target;
  if not found then raise exception 'Administrator not found'; end if;
end $$;
revoke all on function public.add_archive_admin(uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.remove_archive_admin(uuid,uuid) from public, anon, authenticated;
grant execute on function public.add_archive_admin(uuid,uuid,text) to service_role;
grant execute on function public.remove_archive_admin(uuid,uuid) to service_role;
