import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

// Supabase supplies these schemas and roles. The local PostgreSQL test substitutes
// minimal tables and an auth.uid() implementation for the hosted services.
test('migration enforces archive access and membership rules', async () => {
  const db = new PGlite()
  const a = '11111111-1111-4111-8111-111111111111'
  const b = '22222222-2222-4222-8222-222222222222'
  const outsider = '33333333-3333-4333-8333-333333333333'
  const count = async (table) => Number((await db.query('select count(*) as n from public.' + table)).rows[0].n)
  const role = async (name, id = '') => {
    await db.exec('reset role;')
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
    await db.exec('set role ' + name)
  }
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create schema storage;
      grant usage on schema auth, storage, public to anon, authenticated, service_role;
      create table auth.users(id uuid primary key, email text, created_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
    `)
    const migration = (await readFile(new URL('../supabase/migrations/202612270001_archive.sql', import.meta.url), 'utf8'))
      .replace('create extension if not exists pgcrypto;', '')
    await db.exec(migration)
    const libraryMigration = await readFile(new URL('../supabase/migrations/202612270002_personal_library.sql', import.meta.url), 'utf8')
    await db.exec(libraryMigration)
    await db.query('insert into auth.users(id,email) values ($1,$2),($3,$4),($5,$6)', [a,'a@example.test',b,'b@example.test',outsider,'c@example.test'])
    await db.query('insert into public.profiles(id,email,account_created_at) select id,email,created_at from auth.users where id=$1', [a])
    await role('authenticated', a)
    await db.exec(`insert into public.research_papers(title,status,visibility) values
      ('Public paper','published','public'),('Draft paper','draft','public'),('Private paper','published','private');`)
    await db.exec(`insert into public.media_files(bucket,path,name,mime,size,visibility) values
      ('private-documents','private.pdf','Private','application/pdf',12,'private'),
      ('public-media','public.pdf','Public','application/pdf',12,'public');`)
    await db.exec(`insert into storage.objects(bucket_id,name) values
      ('private-documents','private.pdf'),('public-media','public.pdf');`)
    await assert.rejects(db.exec(`update public.research_papers set file_id = (select id from public.media_files where visibility='private') where title='Public paper'`), /Public records require public media/)
    await role('anon')
    assert.equal(await count('research_papers'), 1)
    assert.equal(await count('essays'), 0)
    assert.equal(await count('media_files'), 1)
    assert.equal(Number((await db.query('select count(*) as n from storage.objects')).rows[0].n), 0)
    await assert.rejects(db.exec("insert into public.books(title) values ('Unauthorized')"))
    await assert.rejects(db.exec('select * from public.profiles'))
    await role('authenticated', outsider)
    assert.equal(await count('research_papers'), 1)
    assert.equal(await count('profiles'), 0)
    assert.equal(Number((await db.query('select count(*) as n from storage.objects')).rows[0].n), 0)
    await assert.rejects(db.exec("insert into public.books(title) values ('Unauthorized')"))
    await assert.rejects(db.query('select public.remove_archive_admin($1,$2)', [a,b]))
    await role('service_role')
    await assert.rejects(db.query('select public.remove_archive_admin($1,$2)', [a,a]), /cannot remove your own/)
    await db.query('select public.add_archive_admin($1,$2,$3)', [a,b,'b@example.test'])
    await role('authenticated', b)
    assert.equal(await count('research_papers'), 3)
    assert.equal(await count('profiles'), 2)
    await role('service_role')
    await db.query('select public.remove_archive_admin($1,$2)', [a,b])
    await assert.rejects(db.query('select public.remove_archive_admin($1,$2)', [a,outsider]), /final administrator/)
    await role('authenticated', b)
    assert.equal(await count('research_papers'), 1)
    await assert.rejects(db.exec("insert into public.books(title) values ('Revoked')"))
    // Library data is private to its owner even when another account is an admin.
    await role('service_role')
    await db.query('select public.add_archive_admin($1,$2,$3)', [a,b,'b@example.test'])
    await role('authenticated', a)
    const hash = 'a'.repeat(64)
    const doc = (await db.query(`insert into public.library_documents
      (title,author,original_name,storage_path,sha256,size,page_count,category)
      values ('Test PDF','Test author','test.pdf',$1,$2,100,12,'Philosophy') returning id`, [a + '/' + hash + '.pdf',hash])).rows[0].id
    await db.query('insert into storage.objects(bucket_id,name) values ($1,$2)', ['personal-library',a + '/' + hash + '.pdf'])
    await db.query('select public.save_library_progress($1, $2, $3)', [doc,5,'2026-01-02T00:00:00Z'])
    assert.equal((await db.query('select reading_status from public.library_documents where id=$1', [doc])).rows[0].reading_status, 'reading')
    await db.query('select public.save_library_progress($1, $2, $3)', [doc,2,'2026-01-01T00:00:00Z'])
    assert.equal((await db.query('select page from public.library_progress where document_id=$1', [doc])).rows[0].page, 5)
    await assert.rejects(db.query('select public.save_library_progress($1, $2, $3)', [doc,13,'2026-01-03T00:00:00Z']))
    await db.query('insert into public.library_bookmarks(document_id,page) values ($1,5)', [doc])
    await db.query("insert into public.workspace_notes(document_id,page,body) values ($1,5,'Observation')", [doc])
    await assert.rejects(db.query(`insert into public.library_documents
      (title,original_name,storage_path,sha256,size,page_count) values ('Duplicate','test.pdf',$1,$2,100,12)`, [a + '/' + hash + '.pdf',hash]))
    await db.exec('reset role')
    const bucket = (await db.query("select public from storage.buckets where id='personal-library'")).rows[0]
    assert.equal(bucket.public, false)
    await role('anon')
    await assert.rejects(db.exec('select * from public.library_documents'))
    assert.equal(Number((await db.query("select count(*) n from storage.objects where bucket_id='personal-library'")).rows[0].n), 0)
    await role('authenticated', outsider)
    assert.equal(await count('library_documents'), 0)
    await assert.rejects(db.query('select public.save_library_progress($1,1,now())', [doc]))
    await assert.rejects(db.query('insert into storage.objects(bucket_id,name) values ($1,$2)', ['personal-library',outsider + '/x.pdf']))
    await role('authenticated', b)
    assert.equal(await count('library_documents'), 0)
    assert.equal(await count('workspace_notes'), 0)
    assert.equal(Number((await db.query("select count(*) n from storage.objects where bucket_id='personal-library'")).rows[0].n), 0)
    await assert.rejects(db.query('insert into storage.objects(bucket_id,name) values ($1,$2)', ['personal-library',a + '/other.pdf']))
    await role('authenticated', a)
    assert.equal((await db.query('select * from public.library_categories()')).rows[0].category, 'Philosophy')
    await db.query('delete from public.library_documents where id=$1', [doc])
    assert.equal(await count('library_progress'), 0)
    assert.equal(await count('library_bookmarks'), 0)
    assert.equal(await count('workspace_notes'), 0)
  } finally { await db.close() }
})
