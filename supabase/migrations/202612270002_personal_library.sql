-- Additive migration. Existing archive tables and policies are unchanged.
create table public.library_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 500),
  author text not null default '' check (length(author) <= 500),
  search_text text generated always as (lower(title || ' ' || author)) stored,
  publication_year integer check (publication_year between 1 and 9999),
  category text not null default 'Uncategorized' check (length(trim(category)) between 1 and 100),
  original_name text not null,
  storage_path text not null unique,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  size bigint not null check (size > 0),
  page_count integer not null check (page_count > 0),
  reading_status text not null default 'planned' check (reading_status in ('planned','reading','completed')),
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id,id),
  unique(owner_id,sha256),
  check (storage_path = owner_id::text || '/' || sha256 || '.pdf')
);
create table public.library_collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id,id), unique(owner_id,name)
);
create table public.library_document_collections (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid not null,
  collection_id uuid not null,
  created_at timestamptz not null default now(),
  primary key(document_id,collection_id),
  foreign key(owner_id,document_id) references public.library_documents(owner_id,id) on delete cascade,
  foreign key(owner_id,collection_id) references public.library_collections(owner_id,id) on delete cascade
);
create table public.library_progress (
  document_id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  page integer not null default 1 check (page >= 1),
  last_opened_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(owner_id,document_id) references public.library_documents(owner_id,id) on delete cascade
);
create table public.library_bookmarks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid not null,
  page integer not null check (page >= 1),
  label text not null default '',
  created_at timestamptz not null default now(),
  unique(document_id,page),
  foreign key(owner_id,document_id) references public.library_documents(owner_id,id) on delete cascade
);
create table public.workspace_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid,
  page integer check (page >= 1),
  kind text not null default 'note' check (kind in ('note','quote')),
  title text not null default '',
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(owner_id,document_id) references public.library_documents(owner_id,id) on delete cascade,
  check (page is null or document_id is not null)
);
create index library_added_idx on public.library_documents(owner_id,created_at desc,id);
create index library_opened_idx on public.library_documents(owner_id,last_opened_at desc nulls last,id);
create index library_title_idx on public.library_documents(owner_id,title,id);
create index library_author_idx on public.library_documents(owner_id,author,id);
create index library_category_idx on public.library_documents(owner_id,category,reading_status);
create index library_collection_idx on public.library_document_collections(owner_id,collection_id);
create index workspace_notes_idx on public.workspace_notes(owner_id,created_at desc,id);
create index workspace_notes_document_idx on public.workspace_notes(owner_id,document_id);
do $$ declare t text; begin
  foreach t in array array['library_documents','library_collections','library_document_collections','library_progress','library_bookmarks','workspace_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select,insert,update,delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy owner_admin on public.%I for all to authenticated using (private.is_admin() and owner_id = auth.uid()) with check (private.is_admin() and owner_id = auth.uid())', t);
  end loop;
  foreach t in array array['library_documents','library_collections','library_progress','workspace_notes'] loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;

create function public.library_categories() returns table(category text)
language sql stable security invoker set search_path = '' as $$
  select distinct d.category from public.library_documents d
  where d.owner_id = auth.uid() and private.is_admin() order by d.category;
$$;
revoke all on function public.library_categories() from public, anon;
grant execute on function public.library_categories() to authenticated, service_role;

create function public.save_library_progress(doc uuid, page_number integer, opened timestamptz)
returns void language plpgsql security invoker set search_path = '' as $$
declare total integer;
begin
  select page_count into total from public.library_documents where id = doc and owner_id = auth.uid();
  if not found or not private.is_admin() then raise exception 'Document access required'; end if;
  if page_number < 1 or page_number > total or opened is null then raise exception 'Invalid progress'; end if;
  insert into public.library_progress(document_id,owner_id,page,last_opened_at)
    values(doc,auth.uid(),page_number,opened)
    on conflict (document_id) do update set page = excluded.page, last_opened_at = excluded.last_opened_at
    where public.library_progress.last_opened_at <= excluded.last_opened_at;
  update public.library_documents set last_opened_at = greatest(last_opened_at,opened),
    reading_status = case when reading_status = 'planned' then 'reading' else reading_status end
    where id = doc and owner_id = auth.uid();
end $$;
revoke all on function public.save_library_progress(uuid,integer,timestamptz) from public, anon;
grant execute on function public.save_library_progress(uuid,integer,timestamptz) to authenticated, service_role;
-- The project's global upload limit still applies. This bucket is always private.
insert into storage.buckets(id,name,public,allowed_mime_types)
values ('personal-library','personal-library',false,array['application/pdf'])
on conflict (id) do nothing;
do $$ begin
  if exists(select 1 from storage.buckets where id = 'personal-library' and public) then
    raise exception 'personal-library must be a private bucket';
  end if;
end $$;
create policy personal_library_owner on storage.objects for all to authenticated
using (bucket_id = 'personal-library' and private.is_admin() and split_part(name,'/',1) = auth.uid()::text)
with check (bucket_id = 'personal-library' and private.is_admin() and split_part(name,'/',1) = auth.uid()::text);
