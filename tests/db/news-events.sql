-- Issue #77 ([S3-BE-07]): News (posts) and Events backend, RLS, grants, constraints, and audited admin RPCs.
begin;

insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
insert into public.admins (id, name, is_active) values ('00000000-0000-4000-8000-000000000001', 'News Events Admin', true);
insert into auth.sessions (id, user_id, created_at) values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', statement_timestamp()),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', statement_timestamp() - interval '2 hours');

insert into public.posts (id, title, slug, excerpt, content, category, author, status, published_at, created_at, updated_at) values
  ('00000000-0000-4000-8000-000000007701', 'Berita Terbit', 'berita-terbit', 'Ringkasan berita', 'Isi lengkap berita terbit', 'Pengumuman', 'Pengurus UVICS', 'PUBLISHED', '2026-11-02T09:00:00+08:00', '2026-11-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000007702', 'Berita Draft', 'berita-draft', 'Ringkasan draft', 'Isi draft rahasia', 'Kegiatan', 'Admin', 'DRAFT', null, '2026-11-03T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000007703', 'Berita Arsip', 'berita-arsip', 'Ringkasan arsip', 'Isi arsip rahasia', 'Organisasi', 'Admin', 'ARCHIVED', '2026-10-01T09:00:00+08:00', '2026-10-01T00:00:00Z', '2020-01-01T00:00:00Z');

insert into public.events (id, title, slug, description, location, start_at, end_at, registration_url, status, publication_status, featured, created_at, updated_at) values
  ('00000000-0000-4000-8000-000000007711', 'Event Terbit', 'event-terbit', 'Deskripsi event terbit', 'Kampus UNKLAB', '2026-12-10T14:00:00+08:00', '2026-12-10T16:00:00+08:00', 'https://uvics.id/daftar-event', 'UPCOMING', 'PUBLISHED', true, '2026-11-01T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000007712', 'Event Draft', 'event-draft', 'Deskripsi event draft', 'Online', '2026-12-15T10:00:00+08:00', null, null, 'ONGOING', 'DRAFT', false, '2026-11-02T00:00:00Z', '2020-01-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000007713', 'Event Arsip', 'event-arsip', 'Deskripsi event arsip', 'Online', '2026-10-10T10:00:00+08:00', '2026-10-10T12:00:00+08:00', null, 'FINISHED', 'ARCHIVED', false, '2026-10-01T00:00:00Z', '2020-01-01T00:00:00Z');

-- 1. Constraint, default, grants, dan ketiadaan delete permanen (PRD §40) sebagai pemilik tabel
do $$
declare
  r record;
begin
  insert into public.posts (title, slug) values ('Default Post', 'default-post');
  if (select status from public.posts where slug = 'default-post') is distinct from 'DRAFT'
     or (select published_at from public.posts where slug = 'default-post') is not null
     or (select excerpt from public.posts where slug = 'default-post') is distinct from ''
     or (select content from public.posts where slug = 'default-post') is distinct from '' then
    raise exception 'posts default values mismatch';
  end if;

  insert into public.events (title, slug, start_at) values ('Default Event', 'default-event', '2026-12-20T09:00:00+08:00');
  if (select publication_status from public.events where slug = 'default-event') is distinct from 'DRAFT'
     or (select status from public.events where slug = 'default-event') is distinct from 'UPCOMING'
     or (select featured from public.events where slug = 'default-event') is distinct from false
     or (select description from public.events where slug = 'default-event') is distinct from '' then
    raise exception 'events default values mismatch';
  end if;

  -- events end_at = start_at dan end_at = null diperbolehkan (PRD §65: end_at >= start_at)
  insert into public.events (title, slug, start_at, end_at)
  values ('Same Time Event', 'same-time-event', '2026-12-21T09:00:00+08:00', '2026-12-21T09:00:00+08:00');

  -- Slug duplikat ditolak unique_violation (23505)
  begin
    insert into public.posts (title, slug) values ('Dup Post', 'berita-terbit');
    raise exception 'duplicate post slug accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.events (title, slug, start_at) values ('Dup Event', 'event-terbit', '2026-12-22T09:00:00+08:00');
    raise exception 'duplicate event slug accepted';
  exception when unique_violation then null; end;

  -- Check constraints pada posts & events
  for r in select * from (values
    ('invalid post slug uppercase', $s$insert into public.posts (title, slug) values ('X', 'Bad Slug')$s$),
    ('invalid event slug underscore', $s$insert into public.events (title, slug, start_at) values ('X', 'bad_slug', '2026-12-22T09:00:00Z')$s$),
    ('blank post title', $s$insert into public.posts (title, slug) values ('   ', 'blank-post-title')$s$),
    ('post title > 255', $s$insert into public.posts (title, slug) values (repeat('a', 256), 'long-post-title')$s$),
    ('post excerpt > 1000', $s$insert into public.posts (title, slug, excerpt) values ('X', 'long-post-excerpt', repeat('a', 1001))$s$),
    ('post content > 50000', $s$insert into public.posts (title, slug, content) values ('X', 'long-post-content', repeat('a', 50001))$s$),
    ('post thumbnail > 500', $s$insert into public.posts (title, slug, thumbnail) values ('X', 'long-post-thumb', repeat('a', 501))$s$),
    ('blank post category', $s$insert into public.posts (title, slug, category) values ('X', 'blank-post-cat', '  ')$s$),
    ('post category > 120', $s$insert into public.posts (title, slug, category) values ('X', 'long-post-cat', repeat('a', 121))$s$),
    ('blank post author', $s$insert into public.posts (title, slug, author) values ('X', 'blank-post-author', '   ')$s$),
    ('post author > 160', $s$insert into public.posts (title, slug, author) values ('X', 'long-post-author', repeat('a', 161))$s$),
    ('published post without published_at', $s$insert into public.posts (title, slug, status, published_at) values ('X', 'pub-null-date', 'PUBLISHED', null)$s$),
    ('blank event title', $s$insert into public.events (title, slug, start_at) values ('   ', 'blank-evt-title', '2026-12-22T09:00:00Z')$s$),
    ('event title > 255', $s$insert into public.events (title, slug, start_at) values (repeat('a', 256), 'long-evt-title', '2026-12-22T09:00:00Z')$s$),
    ('event description > 20000', $s$insert into public.events (title, slug, start_at, description) values ('X', 'long-evt-desc', '2026-12-22T09:00:00Z', repeat('a', 20001))$s$),
    ('blank event location', $s$insert into public.events (title, slug, start_at, location) values ('X', 'blank-evt-loc', '2026-12-22T09:00:00Z', '   ')$s$),
    ('event location > 255', $s$insert into public.events (title, slug, start_at, location) values ('X', 'long-evt-loc', '2026-12-22T09:00:00Z', repeat('a', 256))$s$),
    ('event end_at before start_at', $s$insert into public.events (title, slug, start_at, end_at) values ('X', 'end-before-start', '2026-12-22T10:00:00+08:00', '2026-12-22T09:59:59+08:00')$s$),
    ('non-http registration_url', $s$insert into public.events (title, slug, start_at, registration_url) values ('X', 'xss-evt-url', '2026-12-22T10:00:00Z', 'javascript:alert(1)')$s$),
    ('event poster > 500', $s$insert into public.events (title, slug, start_at, poster) values ('X', 'long-evt-poster', '2026-12-22T10:00:00Z', repeat('a', 501))$s$)
  ) v(label, stmt) loop
    begin
      execute r.stmt;
      raise exception '% accepted', r.label;
    exception when check_violation then null; end;
  end loop;

  -- Lifecycle event memakai enum public.event_status
  begin
    insert into public.events (title, slug, start_at, status) values ('X', 'bad-evt-status', '2026-12-22T10:00:00Z', 'OPEN');
    raise exception 'invalid event_status accepted';
  exception when invalid_text_representation then null; end;

  -- Tidak ada grant tulis pada posts dan events untuk anon, authenticated, maupun service_role
  if exists (
    select from unnest(array['posts', 'events']) t,
      unnest(array['anon', 'authenticated', 'service_role']) role_name,
      unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) priv
    where has_table_privilege(role_name, format('public.%I', t), priv)
  ) then
    raise exception 'client or service role has write privilege on posts/events';
  end if;

  -- service_role hanya memiliki SELECT
  if not has_table_privilege('service_role', 'public.posts', 'SELECT')
     or not has_table_privilege('service_role', 'public.events', 'SELECT') then
    raise exception 'service_role missing SELECT on posts/events';
  end if;

  -- anon hanya boleh SELECT proyeksi D41 (+ kolom filter visibilitas) tanpa created_at / updated_at
  if exists (
    select from pg_attribute
    where attrelid = 'public.posts'::regclass and attnum > 0 and not attisdropped
      and has_column_privilege('anon', attrelid, attnum, 'SELECT') is distinct from
        (attname in ('id', 'slug', 'title', 'excerpt', 'content', 'thumbnail', 'category', 'author', 'published_at', 'status'))
  ) then
    raise exception 'anon column grants on posts mismatch D41';
  end if;

  if exists (
    select from pg_attribute
    where attrelid = 'public.events'::regclass and attnum > 0 and not attisdropped
      and has_column_privilege('anon', attrelid, attnum, 'SELECT') is distinct from
        (attname in ('id', 'slug', 'title', 'description', 'location', 'start_at', 'end_at', 'registration_url', 'poster', 'status', 'featured', 'publication_status'))
  ) then
    raise exception 'anon column grants on events mismatch D41';
  end if;

  -- PRD §40: hapus permanen (delete_post / delete_event) tidak disediakan
  if exists (
    select from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('delete_post', 'delete_event')
  ) then
    raise exception 'permanent delete RPC for posts/events must not exist (PRD §40)';
  end if;

  -- Semua 8 RPC mutasi hanya boleh dijalankan oleh authenticated
  if exists (
    select from unnest(array[
      'public.create_post(jsonb)',
      'public.update_post(uuid,jsonb)',
      'public.publish_post(uuid)',
      'public.archive_post(uuid)',
      'public.create_event(jsonb)',
      'public.update_event(uuid,jsonb)',
      'public.publish_event(uuid)',
      'public.archive_event(uuid)'
    ]) fn
    where has_function_privilege('anon', fn::regprocedure, 'EXECUTE')
       or has_function_privilege('service_role', fn::regprocedure, 'EXECUTE')
       or not has_function_privilege('authenticated', fn::regprocedure, 'EXECUTE')
  ) then
    raise exception 'RPC execute privileges for posts/events mismatch';
  end if;
end$$;

-- 2. anon: hanya membaca baris PUBLISHED dengan kolom D41; created_at/updated_at & semua RPC ditolak
set local role anon;
do $$
begin
  if (select count(*) from public.posts) <> 1
     or (select slug from public.posts) is distinct from 'berita-terbit' then
    raise exception 'anon must see only PUBLISHED posts';
  end if;
  if (select count(*) from public.events) <> 1
     or (select slug from public.events) is distinct from 'event-terbit' then
    raise exception 'anon must see only PUBLISHED events';
  end if;

  begin
    perform created_at from public.posts;
    raise exception 'anon read created_at on posts';
  exception when insufficient_privilege then null; end;
  begin
    perform updated_at from public.events;
    raise exception 'anon read updated_at on events';
  exception when insufficient_privilege then null; end;

  begin
    perform public.create_post('{"title":"X","slug":"x"}'::jsonb);
    raise exception 'anon executed create_post';
  exception when insufficient_privilege then null; end;
  begin
    perform public.update_post('00000000-0000-4000-8000-000000007701'::uuid, '{"title":"X"}'::jsonb);
    raise exception 'anon executed update_post';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_post('00000000-0000-4000-8000-000000007702'::uuid);
    raise exception 'anon executed publish_post';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_post('00000000-0000-4000-8000-000000007701'::uuid);
    raise exception 'anon executed archive_post';
  exception when insufficient_privilege then null; end;
  begin
    perform public.create_event('{"title":"X","slug":"x","start_at":"2026-12-22T09:00:00Z"}'::jsonb);
    raise exception 'anon executed create_event';
  exception when insufficient_privilege then null; end;
  begin
    perform public.update_event('00000000-0000-4000-8000-000000007711'::uuid, '{"title":"X"}'::jsonb);
    raise exception 'anon executed update_event';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_event('00000000-0000-4000-8000-000000007712'::uuid);
    raise exception 'anon executed publish_event';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_event('00000000-0000-4000-8000-000000007711'::uuid);
    raise exception 'anon executed archive_event';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- 3. service_role: tidak boleh memanggil RPC admin konten
set local role service_role;
do $$
begin
  begin
    perform public.create_post('{"title":"X","slug":"x"}'::jsonb);
    raise exception 'service_role executed create_post';
  exception when insufficient_privilege then null; end;
  begin
    perform public.create_event('{"title":"X","slug":"x","start_at":"2026-12-22T09:00:00Z"}'::jsonb);
    raise exception 'service_role executed create_event';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- 4. authenticated non-admin dan sesi kedaluwarsa: hanya melihat PUBLISHED dan ditolak semua RPC
do $$
declare
  claims text;
begin
  foreach claims in array array[
    '{"sub":"00000000-0000-4000-8000-000000000002","session_id":"00000000-0000-4000-8000-000000000011"}',
    '{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000012"}'
  ] loop
    perform set_config('request.jwt.claims', claims, true);
    set local role authenticated;
    if (select count(*) from public.posts) <> 1 or (select count(*) from public.events) <> 1 then
      raise exception 'non-admin or expired session leaked draft/archived posts/events';
    end if;
    begin
      perform public.create_post('{"title":"X","slug":"x"}'::jsonb);
      raise exception 'unauthorized create_post allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.update_post('00000000-0000-4000-8000-000000007799'::uuid, 'null'::jsonb);
      raise exception 'unauthorized update_post bypassed guard';
    exception when insufficient_privilege then null; end;
    begin
      perform public.publish_post('00000000-0000-4000-8000-000000007702'::uuid);
      raise exception 'unauthorized publish_post allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.publish_post('00000000-0000-4000-8000-000000007701'::uuid);
      raise exception 'unauthorized idempotent publish_post allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.archive_post('00000000-0000-4000-8000-000000007701'::uuid);
      raise exception 'unauthorized archive_post allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.archive_post('00000000-0000-4000-8000-000000007703'::uuid);
      raise exception 'unauthorized idempotent archive_post allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.create_event('{"title":"X","slug":"x","start_at":"2026-12-22T09:00:00Z"}'::jsonb);
      raise exception 'unauthorized create_event allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.update_event('00000000-0000-4000-8000-000000007799'::uuid, 'null'::jsonb);
      raise exception 'unauthorized update_event bypassed guard';
    exception when insufficient_privilege then null; end;
    begin
      perform public.publish_event('00000000-0000-4000-8000-000000007712'::uuid);
      raise exception 'unauthorized publish_event allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.publish_event('00000000-0000-4000-8000-000000007711'::uuid);
      raise exception 'unauthorized idempotent publish_event allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.archive_event('00000000-0000-4000-8000-000000007711'::uuid);
      raise exception 'unauthorized archive_event allowed';
    exception when insufficient_privilege then null; end;
    begin
      perform public.archive_event('00000000-0000-4000-8000-000000007713'::uuid);
      raise exception 'unauthorized idempotent archive_event allowed';
    exception when insufficient_privilege then null; end;
    reset role;
  end loop;
end$$;

-- Fixtures media intents untuk uji validasi thumbnail (posts) dan poster (events)
insert into private.upload_intents (
  id, owner_id, category, kind, public_id, preset, max_bytes,
  issued_at, expires_at, cleanup_not_before, status, cleanup_status,
  asset_id, version, format, bytes, width, height
) values
  ('00000000-0000-4000-8000-000000007901', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000007901', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-post-7901', 1, 'jpg', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000007902', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000007902', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-post-7902', 1, 'png', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000007903', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000007903', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-evt-7903', 1, 'webp', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000007904', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000007904', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-evt-7904', 1, 'png', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000007905', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000007905', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'PENDING', 'HELD', null, null, null, null, null, null),
  ('00000000-0000-4000-8000-000000007906', '00000000-0000-4000-8000-000000000001', 'certificate', 'pdf', 'uvics/pending/00000000-0000-4000-8000-000000007906', 'uvics_pdf_10mb_v1', 10485760, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-cert-7906', 1, 'pdf', 5000, 0, 0),
  ('00000000-0000-4000-8000-000000007907', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000007907', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-post-7907', 1, 'webp', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000007908', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000007908', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-evt-7908', 1, 'webp', 1000, 100, 100);

-- Media publik untuk skenario publish_post/publish_event yang sudah ada (#88 mewajibkan PUBLIC sebelum terbit)
update private.upload_intents
set publication_status = 'PUBLIC',
    published_public_id = 'uvics/published/' || id::text,
    published_asset_id = 'pub-' || id::text,
    published_version = 1
where id in (
  '00000000-0000-4000-8000-000000007901',
  '00000000-0000-4000-8000-000000007902',
  '00000000-0000-4000-8000-000000007903',
  '00000000-0000-4000-8000-000000007904'
);

-- 5. Active admin: membaca semua baris, validasi media, RPC CRUD + publish + archive ter-audit
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  p_res jsonb;
  p_id uuid;
  p_pub_id uuid;
  e_res jsonb;
  e_id uuid;
  e_pub_id uuid;
  orig_pub_at timestamptz;
  v_payload jsonb;
  audit_rec public.audit_logs;
begin
  if (select count(*) from public.posts) <> 4 or (select count(*) from public.events) <> 5 then
    raise exception 'active admin must read all posts and events';
  end if;

  begin
    insert into public.posts (title, slug) values ('Direct', 'direct-post');
    raise exception 'direct post insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    update public.events set featured = true;
    raise exception 'direct event update allowed';
  exception when insufficient_privilege then null; end;

  -- Posts: media PENDING / kategori salah / non-objek ditolak
  begin
    perform public.create_post(jsonb_build_object('title', 'P', 'slug', 'bad-med-post', 'thumbnail', '00000000-0000-4000-8000-000000007905'));
    raise exception 'pending thumbnail accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform public.create_post(jsonb_build_object('title', 'P', 'slug', 'bad-cat-post', 'thumbnail', '00000000-0000-4000-8000-000000007906'));
    raise exception 'certificate accepted for post thumbnail';
  exception when sqlstate '22023' then null; end;
  foreach v_payload in array array['["title"]'::jsonb, 'null'::jsonb, null::jsonb] loop
    begin
      perform public.create_post(v_payload);
      raise exception 'non-object create_post payload accepted: %', v_payload;
    exception when check_violation then null; end;
  end loop;

  -- create_post selalu DRAFT + published_at NULL, mengikat thumbnail dan menulis audit
  p_res := public.create_post(jsonb_build_object(
    'title', 'Berita Baru',
    'slug', 'berita-baru',
    'excerpt', 'Ringkasan',
    'content', 'Isi berita baru',
    'thumbnail', '00000000-0000-4000-8000-000000007901',
    'category', 'Teknologi',
    'author', 'Divisi Web',
    'status', 'PUBLISHED',
    'published_at', '2026-01-01T00:00:00Z'
  ));
  p_id := (p_res->>'id')::uuid;
  if p_res->>'status' is distinct from 'DRAFT' or p_res->>'published_at' is not null then
    raise exception 'create_post must initialize status DRAFT and published_at NULL';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'POST_CREATED' and entity_id = p_id;
  if audit_rec.old_values is distinct from '{}'::jsonb
     or audit_rec.new_values is distinct from '{"title":"Berita Baru","slug":"berita-baru"}'::jsonb then
    raise exception 'POST_CREATED audit mismatch: %', to_jsonb(audit_rec);
  end if;

  foreach v_payload in array array['["title"]'::jsonb, 'null'::jsonb, null::jsonb] loop
    begin
      perform public.update_post(p_id, v_payload);
      raise exception 'non-object update_post payload accepted: %', v_payload;
    exception when check_violation then null; end;
  end loop;

  -- No-op update pada fixture ber-updated_at lama tidak menggeser updated_at & tidak menulis audit
  perform public.update_post('00000000-0000-4000-8000-000000007702'::uuid, jsonb_build_object('title', 'Berita Draft', 'status', 'PUBLISHED'));
  if (select updated_at from public.posts where id = '00000000-0000-4000-8000-000000007702') is distinct from '2020-01-01T00:00:00Z'::timestamptz
     or exists (select from public.audit_logs where action = 'POST_UPDATED' and entity_id = '00000000-0000-4000-8000-000000007702') then
    raise exception 'no-op update_post modified updated_at or wrote audit';
  end if;

  -- update_post mengganti thumbnail (melepas intent lama 7901), mengabaikan status, dan menulis changed_fields urut abjad
  p_res := public.update_post(p_id, jsonb_build_object(
    'title', 'Berita Baru Revisi',
    'content', 'Isi direvisi',
    'thumbnail', '00000000-0000-4000-8000-000000007902',
    'status', 'PUBLISHED'
  ));
  if p_res->>'status' is distinct from 'DRAFT' then
    raise exception 'update_post modified status';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'POST_UPDATED' and entity_id = p_id;
  if audit_rec.old_values is distinct from '{"title":"Berita Baru","slug":"berita-baru"}'::jsonb
     or audit_rec.new_values is distinct from '{"title":"Berita Baru Revisi","slug":"berita-baru","changed_fields":["content","thumbnail","title"]}'::jsonb then
    raise exception 'POST_UPDATED audit mismatch: %', to_jsonb(audit_rec);
  end if;

  -- publish_post -> idempotent -> archive_post -> re-publish mempertahankan published_at lama & isi audit
  p_res := public.publish_post(p_id);
  orig_pub_at := (p_res->>'published_at')::timestamptz;
  if p_res->>'status' is distinct from 'PUBLISHED' or orig_pub_at is null then
    raise exception 'publish_post failed';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'POST_PUBLISHED' and entity_id = p_id;
  if audit_rec.old_values is distinct from '{"status":"DRAFT"}'::jsonb
     or audit_rec.new_values is distinct from '{"status":"PUBLISHED"}'::jsonb then
    raise exception 'POST_PUBLISHED audit mismatch: %', to_jsonb(audit_rec);
  end if;
  perform public.publish_post(p_id); -- idempotent
  if (select count(*) from public.audit_logs where action = 'POST_PUBLISHED' and entity_id = p_id) <> 1 then
    raise exception 'publish_post not idempotent';
  end if;
  p_res := public.archive_post(p_id);
  if p_res->>'status' is distinct from 'ARCHIVED' then
    raise exception 'archive_post failed';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'POST_ARCHIVED' and entity_id = p_id;
  if audit_rec.old_values is distinct from '{"status":"PUBLISHED"}'::jsonb
     or audit_rec.new_values is distinct from '{"status":"ARCHIVED"}'::jsonb then
    raise exception 'POST_ARCHIVED audit mismatch: %', to_jsonb(audit_rec);
  end if;
  perform public.archive_post(p_id); -- idempotent
  if (select count(*) from public.audit_logs where action = 'POST_ARCHIVED' and entity_id = p_id) <> 1 then
    raise exception 'archive_post not idempotent';
  end if;
  -- Mengosongkan thumbnail saat archived melepas 7902
  perform public.update_post(p_id, '{"thumbnail":null}'::jsonb);
  -- Terbit ulang dari ARCHIVED pada fixture 7703 (published_at 2026-10-01) mempertahankan published_at lama + trigger updated_at bergeser
  p_res := public.publish_post('00000000-0000-4000-8000-000000007703'::uuid);
  if p_res->>'status' is distinct from 'PUBLISHED'
     or (p_res->>'published_at')::timestamptz is distinct from '2026-10-01T09:00:00+08:00'::timestamptz then
    raise exception 're-publish post overwrote historical published_at: %', p_res;
  end if;
  p_res := public.update_post('00000000-0000-4000-8000-000000007703'::uuid, '{"title":"Berita Arsip Terbit Ulang"}'::jsonb);
  if (p_res->>'updated_at')::timestamptz <= '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'posts_updated trigger did not advance updated_at';
  end if;

  -- Events: end_at < start_at & non-objek ditolak
  begin
    perform public.create_event(jsonb_build_object(
      'title', 'Event Salah Waktu',
      'slug', 'event-salah-waktu',
      'start_at', '2026-12-25T14:00:00+08:00',
      'end_at', '2026-12-25T13:00:00+08:00'
    ));
    raise exception 'create_event accepted end_at before start_at';
  exception when check_violation then null; end;
  foreach v_payload in array array['["title"]'::jsonb, 'null'::jsonb, null::jsonb] loop
    begin
      perform public.create_event(v_payload);
      raise exception 'non-object create_event payload accepted: %', v_payload;
    exception when check_violation then null; end;
  end loop;

  e_res := public.create_event(jsonb_build_object(
    'title', 'Event Baru',
    'slug', 'event-baru',
    'description', 'Deskripsi event baru',
    'location', 'Auditorium',
    'start_at', '2026-12-26T09:00:00+08:00',
    'end_at', '2026-12-26T12:00:00+08:00',
    'registration_url', 'https://uvics.id/evt-v1',
    'poster', '00000000-0000-4000-8000-000000007903',
    'status', 'ONGOING',
    'publication_status', 'PUBLISHED',
    'featured', true
  ));
  e_id := (e_res->>'id')::uuid;
  if e_res->>'publication_status' is distinct from 'DRAFT'
     or e_res->>'status' is distinct from 'ONGOING' then
    raise exception 'create_event status initialization mismatch';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'EVENT_CREATED' and entity_id = e_id;
  if audit_rec.old_values is distinct from '{}'::jsonb
     or audit_rec.new_values is distinct from '{"title":"Event Baru","slug":"event-baru","registration_url":"https://uvics.id/evt-v1"}'::jsonb then
    raise exception 'EVENT_CREATED audit mismatch: %', to_jsonb(audit_rec);
  end if;

  foreach v_payload in array array['["title"]'::jsonb, 'null'::jsonb, null::jsonb] loop
    begin
      perform public.update_event(e_id, v_payload);
      raise exception 'non-object update_event payload accepted: %', v_payload;
    exception when check_violation then null; end;
  end loop;

  -- update_event end_at sebelum start_at lama ditolak 23514
  begin
    perform public.update_event(e_id, '{"end_at":"2026-12-26T08:00:00+08:00"}'::jsonb);
    raise exception 'update_event accepted end_at before start_at';
  exception when check_violation then null; end;

  -- No-op update pada fixture event ber-updated_at lama
  perform public.update_event('00000000-0000-4000-8000-000000007712'::uuid, jsonb_build_object('title', 'Event Draft', 'publication_status', 'PUBLISHED'));
  if (select updated_at from public.events where id = '00000000-0000-4000-8000-000000007712') is distinct from '2020-01-01T00:00:00Z'::timestamptz
     or exists (select from public.audit_logs where action = 'EVENT_UPDATED' and entity_id = '00000000-0000-4000-8000-000000007712') then
    raise exception 'no-op update_event modified updated_at or wrote audit';
  end if;

  -- Update nyata pada fixture event ber-updated_at lama menggeser updated_at (events_updated trigger)
  e_res := public.update_event('00000000-0000-4000-8000-000000007713'::uuid, '{"title":"Event Arsip Revisi"}'::jsonb);
  if (e_res->>'updated_at')::timestamptz <= '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'events_updated trigger did not advance updated_at';
  end if;

  e_res := public.update_event(e_id, jsonb_build_object(
    'title', 'Event Baru Revisi',
    'registration_url', 'https://uvics.id/evt-v2',
    'poster', '00000000-0000-4000-8000-000000007904',
    'status', 'FINISHED',
    'publication_status', 'PUBLISHED'
  ));
  if e_res->>'publication_status' is distinct from 'DRAFT' or e_res->>'status' is distinct from 'FINISHED' then
    raise exception 'update_event status mismatch';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'EVENT_UPDATED' and entity_id = e_id;
  if audit_rec.old_values is distinct from '{"title":"Event Baru","slug":"event-baru","registration_url":"https://uvics.id/evt-v1"}'::jsonb
     or audit_rec.new_values is distinct from '{"title":"Event Baru Revisi","slug":"event-baru","registration_url":"https://uvics.id/evt-v2","changed_fields":["poster","registration_url","status","title"]}'::jsonb then
    raise exception 'EVENT_UPDATED audit mismatch: %', to_jsonb(audit_rec);
  end if;

  -- publish_event -> archive_event (verifikasi idempoten & isi audit)
  e_res := public.publish_event(e_id);
  if e_res->>'publication_status' is distinct from 'PUBLISHED' then
    raise exception 'publish_event failed';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'EVENT_PUBLISHED' and entity_id = e_id;
  if audit_rec.old_values is distinct from '{"publication_status":"DRAFT"}'::jsonb
     or audit_rec.new_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb then
    raise exception 'EVENT_PUBLISHED audit mismatch: %', to_jsonb(audit_rec);
  end if;
  perform public.publish_event(e_id);
  if (select count(*) from public.audit_logs where action = 'EVENT_PUBLISHED' and entity_id = e_id) <> 1 then
    raise exception 'publish_event not idempotent';
  end if;
  e_res := public.archive_event(e_id);
  if e_res->>'publication_status' is distinct from 'ARCHIVED' then
    raise exception 'archive_event failed';
  end if;
  select * into strict audit_rec from public.audit_logs where action = 'EVENT_ARCHIVED' and entity_id = e_id;
  if audit_rec.old_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb
     or audit_rec.new_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb then
    raise exception 'EVENT_ARCHIVED audit mismatch: %', to_jsonb(audit_rec);
  end if;
  perform public.archive_event(e_id);
  if (select count(*) from public.audit_logs where action = 'EVENT_ARCHIVED' and entity_id = e_id) <> 1 then
    raise exception 'archive_event not idempotent';
  end if;

  -- Siapkan post & event untuk uji proteksi intent berstatus PUBLISHING (7907, 7908)
  p_pub_id := (public.create_post(jsonb_build_object(
    'title', 'Berita Publishing',
    'slug', 'berita-publishing',
    'thumbnail', '00000000-0000-4000-8000-000000007907'
  ))->>'id')::uuid;
  e_pub_id := (public.create_event(jsonb_build_object(
    'title', 'Event Publishing',
    'slug', 'event-publishing',
    'start_at', '2026-12-27T09:00:00+08:00',
    'poster', '00000000-0000-4000-8000-000000007908'
  ))->>'id')::uuid;
  perform set_config('uvics.test_post_pub_id', p_pub_id::text, true);
  perform set_config('uvics.test_event_pub_id', e_pub_id::text, true);

  -- Missing ID -> P0002
  begin
    perform public.update_post(gen_random_uuid(), '{"title":"X"}'::jsonb);
    raise exception 'missing post reported success';
  exception when no_data_found then null; end;
  begin
    perform public.archive_event(gen_random_uuid());
    raise exception 'missing event reported success';
  exception when no_data_found then null; end;
end$$;
reset role;

-- Tandai 7907 (post) dan 7908 (event) sebagai PUBLISHING, lalu kosongkan kolom media keduanya
do $$
declare
  u uuid := '00000000-0000-4000-8000-000000000001';
  s uuid := '00000000-0000-4000-8000-000000000011';
begin
  perform public.begin_media_publication(u, s, '00000000-0000-4000-8000-000000007907'::uuid, 'post', current_setting('uvics.test_post_pub_id')::uuid);
  perform public.begin_media_publication(u, s, '00000000-0000-4000-8000-000000007908'::uuid, 'event', current_setting('uvics.test_event_pub_id')::uuid);
end$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
begin
  perform public.update_post(current_setting('uvics.test_post_pub_id')::uuid, '{"thumbnail":null}'::jsonb);
  perform public.update_event(current_setting('uvics.test_event_pub_id')::uuid, '{"poster":null}'::jsonb);
end$$;
reset role;

-- Verifikasi pelepasan intent media yatim (7901..7903 dilepas; 7904 tetap terikat ke event; 7907 & 7908 PUBLISHING tidak dilepas)
do $$
declare
  v_post_pub_id uuid := current_setting('uvics.test_post_pub_id')::uuid;
  v_event_pub_id uuid := current_setting('uvics.test_event_pub_id')::uuid;
begin
  if (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000007901') is not null
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000007902') is not null
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000007903') is not null then
    raise exception 'replaced or cleared post/event media intent was not released';
  end if;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000007904') is distinct from 'event'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000007904') is null then
    raise exception 'active event poster intent 7904 was not bound';
  end if;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000007907') is distinct from 'post'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000007907') is distinct from v_post_pub_id
     or (select publication_status from private.upload_intents where id = '00000000-0000-4000-8000-000000007907') is distinct from 'PUBLISHING' then
    raise exception 'PUBLISHING post intent 7907 was released or altered';
  end if;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000007908') is distinct from 'event'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000007908') is distinct from v_event_pub_id
     or (select publication_status from private.upload_intents where id = '00000000-0000-4000-8000-000000007908') is distinct from 'PUBLISHING' then
    raise exception 'PUBLISHING event intent 7908 was released or altered';
  end if;
end$$;

-- 6. Atomisitas: Kegagalan audit membatalkan mutasi posts & events
create function public.fail_news_events_audit_fixture() returns trigger language plpgsql as $$
begin
  raise exception 'news events audit fixture failure';
end$$;
create trigger fail_news_events_audit_fixture before insert on public.audit_logs for each row execute function public.fail_news_events_audit_fixture();

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
begin
  begin
    perform public.create_post('{"title":"Rollback Post","slug":"rollback-post"}'::jsonb);
    raise exception 'create_post succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
  begin
    perform public.update_post('00000000-0000-4000-8000-000000007702'::uuid, '{"title":"Changed"}'::jsonb);
    raise exception 'update_post succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
  begin
    perform public.publish_post('00000000-0000-4000-8000-000000007702'::uuid);
    raise exception 'publish_post succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
  begin
    perform public.archive_post('00000000-0000-4000-8000-000000007701'::uuid);
    raise exception 'archive_post succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
  begin
    perform public.create_event('{"title":"Rollback Event","slug":"rollback-event","start_at":"2026-12-30T10:00:00Z"}'::jsonb);
    raise exception 'create_event succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
  begin
    perform public.update_event('00000000-0000-4000-8000-000000007712'::uuid, '{"title":"Changed"}'::jsonb);
    raise exception 'update_event succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
  begin
    perform public.publish_event('00000000-0000-4000-8000-000000007712'::uuid);
    raise exception 'publish_event succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
  begin
    perform public.archive_event('00000000-0000-4000-8000-000000007711'::uuid);
    raise exception 'archive_event succeeded without audit';
  exception when raise_exception then
    if sqlerrm <> 'news events audit fixture failure' then raise; end if;
  end;
end$$;
reset role;
drop trigger fail_news_events_audit_fixture on public.audit_logs;
drop function public.fail_news_events_audit_fixture();

do $$
begin
  if exists (select from public.posts where slug = 'rollback-post')
     or exists (select from public.events where slug = 'rollback-event')
     or (select status from public.posts where id = '00000000-0000-4000-8000-000000007702') is distinct from 'DRAFT'
     or (select status from public.posts where id = '00000000-0000-4000-8000-000000007701') is distinct from 'PUBLISHED'
     or (select publication_status from public.events where id = '00000000-0000-4000-8000-000000007712') is distinct from 'DRAFT'
     or (select publication_status from public.events where id = '00000000-0000-4000-8000-000000007711') is distinct from 'PUBLISHED' then
    raise exception 'news/events mutations were not rolled back upon audit failure';
  end if;
end$$;

-- =====================================================================
-- Issue #88 (extended): Block publish_post / publish_event with non-PUBLIC media
-- =====================================================================
insert into private.upload_intents (
  id, owner_id, category, kind, public_id, preset, max_bytes,
  issued_at, expires_at, cleanup_not_before, status, cleanup_status,
  asset_id, version, format, bytes, width, height
) values
  ('00000000-0000-4000-8000-000000008811', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000008811', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-8811', 1, 'png', 1024, 100, 100),
  ('00000000-0000-4000-8000-000000008812', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000008812', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-8812', 1, 'png', 1024, 100, 100);

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  v_post_id uuid;
  v_event_id uuid;
  v_hint text;
begin
  v_post_id := (public.create_post(jsonb_build_object(
    'title', 'Gate Post #88', 'slug', 'gate-post-88',
    'thumbnail', '00000000-0000-4000-8000-000000008811'
  ))->>'id')::uuid;
  v_event_id := (public.create_event(jsonb_build_object(
    'title', 'Gate Event #88', 'slug', 'gate-event-88',
    'start_at', '2026-12-20T06:00:00Z',
    'poster', '00000000-0000-4000-8000-000000008812'
  ))->>'id')::uuid;

  perform set_config('uvics.g88_post', v_post_id::text, true);
  perform set_config('uvics.g88_event', v_event_id::text, true);

  begin
    perform public.publish_post(v_post_id);
    raise exception 'publish_post should reject private thumbnail';
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from 'media_not_public' then raise exception 'wrong hint: %', v_hint; end if;
  end;

  begin
    perform public.publish_event(v_event_id);
    raise exception 'publish_event should reject private poster';
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from 'media_not_public' then raise exception 'wrong hint: %', v_hint; end if;
  end;
end$$;
reset role;

update private.upload_intents
set publication_status = 'PUBLIC',
    published_public_id = 'uvics/published/' || id::text,
    published_asset_id = 'pub-' || id::text,
    published_version = 1
where id in (
  '00000000-0000-4000-8000-000000008811',
  '00000000-0000-4000-8000-000000008812'
);

set local role authenticated;
select public.publish_post(current_setting('uvics.g88_post')::uuid);
select public.publish_event(current_setting('uvics.g88_event')::uuid);
reset role;

do $$
begin
  if (select status from public.posts where id = current_setting('uvics.g88_post')::uuid) <> 'PUBLISHED'
     or (select publication_status from public.events where id = current_setting('uvics.g88_event')::uuid) <> 'PUBLISHED' then
    raise exception '#88 publish_post/publish_event after PUBLIC media failed';
  end if;
end$$;

-- #88: gate yang sama berlaku pada konten yang sudah terbit (update_*), bukan hanya publish_*.
insert into private.upload_intents (
  id, owner_id, category, kind, public_id, preset, max_bytes,
  issued_at, expires_at, cleanup_not_before, status, cleanup_status,
  asset_id, version, format, bytes, width, height
)
select
  id::uuid, '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/' || id, 'uvics_image_5mb_v1', 5242880,
  statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD',
  'asset-' || id, 1, 'png', 1024, 100, 100
from unnest(array[
  '00000000-0000-4000-8000-000000008813',
  '00000000-0000-4000-8000-000000008814',
  '00000000-0000-4000-8000-000000008815'
]) as id;

-- Blok exception membatalkan seluruh efek RPC yang ditolak, sama seperti transaksi RPC di hosted.
create function pg_temp.g88_expect_rejected(p_sql text, p_id uuid, p_changes jsonb default null)
returns void language plpgsql as $$
declare
  v_hint text;
begin
  begin
    execute p_sql using p_id, p_changes;
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from 'media_not_public' then
      raise exception '%: wrong hint %', p_sql, v_hint;
    end if;
    return;
  end;
  raise exception '% accepted non-public media %', p_sql, p_changes;
end;
$$;

-- p_id: konten PUBLISHED dengan gambar PUBLIC. p_next: gambar pengganti. p_private: gambar yang tidak pernah publik.
create function pg_temp.g88_published_gate(p_entity text, p_table text, p_field text, p_id uuid, p_next uuid, p_private uuid)
returns void language plpgsql as $$
declare
  c_admin constant uuid := '00000000-0000-4000-8000-000000000001';
  c_session constant uuid := '00000000-0000-4000-8000-000000000011';
  c_admin_claims constant text := jsonb_build_object('sub', c_admin, 'session_id', c_session)::text;
  v_update constant text := format('select public.update_%s($1, $2)', p_entity);
  v_select constant text := format('select to_jsonb(x) from public.%I x where id = $1', p_table);
  v_visible constant text := format('select count(*) from public.%I where id = $1 and %I = $2', p_table, p_field);
  v_before jsonb;
  v_after jsonb;
  v_text text;
  v_count bigint;
begin
  execute v_select into v_before using p_id;
  perform set_config('request.jwt.claims', c_admin_claims, true);

  -- Mengganti gambar: PRIVATE, PUBLISHING, dan FAILED ditolak, baris lama utuh, intent tidak ikut terikat.
  foreach v_text in array array['PRIVATE', 'PUBLISHING', 'FAILED'] loop
    update private.upload_intents set publication_status = v_text where id = p_next;
    set local role authenticated;
    perform pg_temp.g88_expect_rejected(v_update, p_id, jsonb_build_object('title', 'Judul Ditolak', p_field, p_next));
    reset role;
    execute v_select into v_after using p_id;
    if v_after is distinct from v_before
       or exists (select 1 from private.upload_intents where id = p_next and reference_id is not null) then
      raise exception '% changed after rejected % media', p_entity, v_text;
    end if;
  end loop;

  -- anon dan authenticated non-admin tidak membaca UUID yang ditolak.
  foreach v_text in array array['anon', 'authenticated'] loop
    perform set_config('request.jwt.claims', case v_text when 'anon' then '{}' else '{"sub":"00000000-0000-4000-8000-000000000002"}' end, true);
    perform set_config('role', v_text, true);
    execute v_visible into v_count using p_id, p_next::text;
    reset role;
    if v_count <> 0 then
      raise exception '% reads rejected % media', v_text, p_entity;
    end if;
  end loop;
  perform set_config('request.jwt.claims', c_admin_claims, true);

  -- Judul konten terbit tetap bisa diubah, termasuk saat form mengirim ulang gambar lama yang belum publik
  -- (baris yang terbit sebelum migration ini).
  update private.upload_intents set publication_status = 'PRIVATE' where id = (v_before->>p_field)::uuid;
  set local role authenticated;
  execute v_update using p_id, jsonb_build_object('title', 'Judul Baru');
  execute v_update using p_id, jsonb_build_object('title', 'Judul Terbaru', p_field, v_before->>p_field);
  reset role;
  execute v_select into v_after using p_id;
  if v_after->>'title' <> 'Judul Terbaru' or v_after->>p_field is distinct from v_before->>p_field then
    raise exception '% title update failed', p_entity;
  end if;

  -- Alur sah: publikasikan gambar dengan referensi record ini, lalu ganti. anon membaca gambar baru.
  perform public.begin_media_publication(c_admin, c_session, p_next, p_entity, p_id);
  perform public.finish_media_publication(c_admin, c_session, p_next, 'pub-' || p_next, 1);
  set local role authenticated;
  execute v_update using p_id, jsonb_build_object(p_field, p_next);
  set local role anon;
  execute v_visible into v_count using p_id, p_next::text;
  reset role;
  if v_count <> 1 then
    raise exception '% rejected PUBLIC media', p_entity;
  end if;

  -- Mengosongkan gambar boleh; menambah gambar privat ke konten terbit tanpa gambar ditolak.
  set local role authenticated;
  execute v_update using p_id, jsonb_build_object(p_field, null);
  perform pg_temp.g88_expect_rejected(v_update, p_id, jsonb_build_object(p_field, p_private));

  -- Konten arsip boleh memakai gambar privat, tetapi tidak bisa diterbitkan ulang dengannya.
  execute format('select public.archive_%s($1)', p_entity) using p_id;
  execute v_update using p_id, jsonb_build_object(p_field, p_private);
  perform pg_temp.g88_expect_rejected(format('select public.publish_%s($1)', p_entity), p_id);
  execute v_update using p_id, jsonb_build_object(p_field, null);
  reset role;
end;
$$;

select pg_temp.g88_published_gate('post', 'posts', 'thumbnail', current_setting('uvics.g88_post')::uuid, '00000000-0000-4000-8000-000000008814', '00000000-0000-4000-8000-000000008813');
select pg_temp.g88_published_gate('event', 'events', 'poster', current_setting('uvics.g88_event')::uuid, '00000000-0000-4000-8000-000000008815', '00000000-0000-4000-8000-000000008813');

-- Jalur di luar RPC (SQL operator atau seed) ikut diperiksa, dan fungsi trigger tidak bisa dipanggil langsung.
do $$
declare
  r text;
begin
  perform pg_temp.g88_expect_rejected(
    'insert into public.events (title, slug, start_at, publication_status, poster) values (''Langsung'', ''gate-langsung-88'', ''2026-12-20T06:00:00Z'', ''PUBLISHED'', $1::text)',
    '00000000-0000-4000-8000-000000008813'
  );
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(r, 'private.require_public_media()', 'execute') then
      raise exception '% should not execute private.require_public_media', r;
    end if;
  end loop;
end$$;

rollback;
