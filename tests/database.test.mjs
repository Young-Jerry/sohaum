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
  } finally { await db.close() }
})
