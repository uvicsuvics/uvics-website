begin;

insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
insert into public.admins (id, name, is_active) values ('00000000-0000-4000-8000-000000000001', 'Content Admin', true);
insert into auth.sessions (id, user_id, created_at) values ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', statement_timestamp());

insert into public.members (id, full_name) values ('00000000-0000-4000-8000-000000000701', 'Achievement Member'), ('00000000-0000-4000-8000-000000000702', 'Project Member');
insert into public.competitions (id, title, slug, organizer, status, publication_status, updated_at) values
  ('00000000-0000-4000-8000-000000000711', 'Published Comp', 'published-comp', 'Org', 'OPEN', 'PUBLISHED', '2020-01-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000000712', 'Draft Comp', 'draft-comp', 'Org', 'OPEN', 'DRAFT', statement_timestamp()),
  ('00000000-0000-4000-8000-000000000713', 'Archived Comp', 'archived-comp', 'Org', 'FINISHED', 'ARCHIVED', '2020-01-01T00:00:00Z');
insert into public.achievements (id, title, slug, competition_name, ranking, achievement_date, publication_status, updated_at) values
  ('00000000-0000-4000-8000-000000000721', 'Published Ach', 'published-ach', 'Comp', 'Juara 1', '2026-01-01', 'PUBLISHED', '2020-01-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000000722', 'Draft Ach', 'draft-ach', 'Comp', 'Juara 2', '2026-01-02', 'DRAFT', statement_timestamp()),
  ('00000000-0000-4000-8000-000000000723', 'Archived Ach', 'archived-ach', 'Comp', 'Juara 3', '2026-01-03', 'ARCHIVED', '2020-01-01T00:00:00Z');
insert into public.achievement_certificates (achievement_id, certificate_file) values
  ('00000000-0000-4000-8000-000000000721', 'uvics/private/certificate-721');
insert into public.achievement_members (achievement_id, member_id, member_name, role) values
  ('00000000-0000-4000-8000-000000000721', '00000000-0000-4000-8000-000000000701', null, 'Ketua'),
  ('00000000-0000-4000-8000-000000000721', null, 'Peserta Luar', 'Anggota'),
  ('00000000-0000-4000-8000-000000000722', null, 'Peserta Draft', null);
insert into public.projects (id, title, slug, summary, status, publication_status, updated_at) values
  ('00000000-0000-4000-8000-000000000731', 'Published Proj', 'published-proj', 'Ringkasan', 'ARCHIVED', 'PUBLISHED', '2020-01-01T00:00:00Z'),
  ('00000000-0000-4000-8000-000000000732', 'Draft Proj', 'draft-proj', 'Ringkasan', 'PLANNED', 'DRAFT', statement_timestamp()),
  ('00000000-0000-4000-8000-000000000733', 'Archived Proj', 'archived-proj', 'Ringkasan', 'COMPLETED', 'ARCHIVED', '2020-01-01T00:00:00Z');
insert into public.project_members (project_id, member_id, member_name) values
  ('00000000-0000-4000-8000-000000000731', '00000000-0000-4000-8000-000000000702', null),
  ('00000000-0000-4000-8000-000000000732', null, 'Kontributor Draft');

-- Constraint (sebagai pemilik tabel)
do $$
begin
  insert into public.competitions (title, slug, organizer) values ('Default', 'default-comp', 'Org');
  if (select publication_status from public.competitions where slug = 'default-comp') <> 'DRAFT' then
    raise exception 'new content must default to DRAFT (D17)';
  end if;
  begin
    insert into public.competitions (title, slug, organizer, registration_deadline, competition_date) values ('Late', 'late-comp', 'Org', '2026-02-02', '2026-02-01');
    raise exception 'registration_deadline after competition_date accepted';
  exception when check_violation then null; end;
  begin
    insert into public.competitions (title, slug, organizer, registration_url) values ('Xss', 'xss-comp', 'Org', 'javascript:alert(1)');
    raise exception 'non-http registration_url accepted';
  exception when check_violation then null; end;
  begin
    insert into public.projects (title, slug, summary, repository_url) values ('Xss', 'xss-proj', 'S', 'data:text/html,x');
    raise exception 'non-http repository_url accepted';
  exception when check_violation then null; end;
  begin
    insert into public.competitions (title, slug, organizer, guidebook_url) values ('Xss', 'xss-guide', 'Org', 'javascript:alert(1)');
    raise exception 'non-http guidebook_url accepted';
  exception when check_violation then null; end;
  begin
    insert into public.projects (title, slug, summary, project_url) values ('Xss', 'xss-site', 'S', 'javascript:alert(1)');
    raise exception 'non-http project_url accepted';
  exception when check_violation then null; end;
  begin
    insert into public.projects (title, slug, summary, start_date, end_date) values ('Late', 'late-proj', 'S', '2026-02-02', '2026-02-01');
    raise exception 'project start_date after end_date accepted';
  exception when check_violation then null; end;
  begin
    insert into public.competitions (title, slug, organizer) values ('Dup', 'published-comp', 'Org');
    raise exception 'duplicate slug accepted';
  exception when unique_violation then null; end;
  begin
    insert into public.achievements (title, slug, competition_name, ranking, achievement_date) values ('Bad', 'Bad Slug', 'C', '1', '2026-01-01');
    raise exception 'invalid slug accepted';
  exception when check_violation then null; end;
  -- U17: level memakai kode baku content_level
  begin
    insert into public.competitions (title, slug, organizer, level) values ('Lvl', 'lvl-comp', 'Org', 'Nasional');
    raise exception 'free-text competition level accepted';
  exception when invalid_text_representation then null; end;
  begin
    insert into public.achievements (title, slug, competition_name, ranking, achievement_date, level) values ('Lvl', 'lvl-ach', 'C', '1', '2026-01-01', 'National');
    raise exception 'free-text achievement level accepted';
  exception when invalid_text_representation then null; end;
  -- Kolom media berisi referensi, maksimal 500 karakter
  begin
    insert into public.competitions (title, slug, organizer, poster) values ('Media', 'media-comp', 'Org', repeat('a', 501));
    raise exception 'poster longer than 500 accepted';
  exception when check_violation then null; end;
  begin
    insert into public.achievements (title, slug, competition_name, ranking, achievement_date, cover_image) values ('Media', 'media-ach', 'C', '1', '2026-01-01', repeat('a', 501));
    raise exception 'achievement cover_image longer than 500 accepted';
  exception when check_violation then null; end;
  begin
    insert into public.projects (title, slug, summary, cover_image) values ('Media', 'media-proj', 'S', repeat('a', 501));
    raise exception 'project cover_image longer than 500 accepted';
  exception when check_violation then null; end;
  -- Batas panjang field (sama dengan Zod)
  declare
    r record;
  begin
    for r in select * from (values
      ('achievement organizer > 255', $s$insert into public.achievements (title, slug, competition_name, ranking, achievement_date, organizer) values ('L', 'len-1', 'C', '1', '2026-01-01', repeat('a', 256))$s$),
      ('competition category > 120', $s$insert into public.competitions (title, slug, organizer, category) values ('L', 'len-2', 'Org', repeat('a', 121))$s$),
      ('competition team_size > 100', $s$insert into public.competitions (title, slug, organizer, team_size) values ('L', 'len-3', 'Org', repeat('a', 101))$s$),
      ('competition eligibility > 2000', $s$insert into public.competitions (title, slug, organizer, eligibility) values ('L', 'len-4', 'Org', repeat('a', 2001))$s$),
      ('achievement ranking > 120', $s$insert into public.achievements (title, slug, competition_name, ranking, achievement_date) values ('L', 'len-5', 'C', repeat('a', 121), '2026-01-01')$s$),
      ('empty achievement ranking', $s$insert into public.achievements (title, slug, competition_name, ranking, achievement_date) values ('L', 'len-6', 'C', '', '2026-01-01')$s$),
      ('achievement member role > 120', $s$insert into public.achievement_members (achievement_id, member_name, role) values ('00000000-0000-4000-8000-000000000721', 'X', repeat('a', 121))$s$),
      ('project member role > 120', $s$insert into public.project_members (project_id, member_name, role) values ('00000000-0000-4000-8000-000000000731', 'X', repeat('a', 121))$s$),
      ('competition description > 20000', $s$insert into public.competitions (title, slug, organizer, description) values ('L', 'len-9', 'Org', repeat('a', 20001))$s$),
      ('achievement description > 20000', $s$insert into public.achievements (title, slug, competition_name, ranking, achievement_date, description) values ('L', 'len-10', 'C', '1', '2026-01-01', repeat('a', 20001))$s$),
      ('project description > 20000', $s$insert into public.projects (title, slug, summary, description) values ('L', 'len-11', 'S', repeat('a', 20001))$s$),
      ('blank project summary', $s$insert into public.projects (title, slug, summary) values ('L', 'len-12', '   ')$s$),
      ('project summary > 500', $s$insert into public.projects (title, slug, summary) values ('L', 'len-13', repeat('a', 501))$s$)
    ) v(label, stmt) loop
      begin
        execute r.stmt;
        raise exception '% accepted', r.label;
      exception when check_violation then null; end;
    end loop;
  end;
  -- D18
  begin
    insert into public.achievement_members (achievement_id) values ('00000000-0000-4000-8000-000000000721');
    raise exception 'member row without member_id and member_name accepted';
  exception when check_violation then null; end;
  begin
    insert into public.project_members (project_id, member_name) values ('00000000-0000-4000-8000-000000000731', null);
    raise exception 'project member without member_id and member_name accepted';
  exception when check_violation then null; end;
  begin
    insert into public.achievement_members (achievement_id, member_id) values ('00000000-0000-4000-8000-000000000721', '00000000-0000-4000-8000-0000000007ff');
    raise exception 'unknown member_id accepted';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.achievement_members (achievement_id, member_id) values ('00000000-0000-4000-8000-000000000721', '00000000-0000-4000-8000-000000000701');
    raise exception 'same member linked twice to one achievement';
  exception when unique_violation then null; end;
  -- PostgreSQL 18 melempar restrict_violation untuk ON DELETE RESTRICT; versi 17 (CI) foreign_key_violation.
  begin
    delete from public.members where id = '00000000-0000-4000-8000-000000000701';
    raise exception 'member linked to an achievement hard-deleted (D14)';
  exception when foreign_key_violation or restrict_violation then null; end;
  begin
    delete from public.members where id = '00000000-0000-4000-8000-000000000702';
    raise exception 'member linked to a project hard-deleted (D14)';
  exception when foreign_key_violation or restrict_violation then null; end;
  begin
    insert into public.project_members (project_id, member_id) values ('00000000-0000-4000-8000-000000000731', '00000000-0000-4000-8000-000000000702');
    raise exception 'same member linked twice to one project';
  exception when unique_violation then null; end;
  -- U18: certificate_file pindah ke tabel khusus admin
  if exists (select from information_schema.columns where table_schema = 'public' and table_name = 'achievements' and column_name = 'certificate_file') then
    raise exception 'certificate_file must not live on public achievements (U18)';
  end if;
  begin
    insert into public.achievement_certificates (achievement_id, certificate_file) values ('00000000-0000-4000-8000-000000000722', '');
    raise exception 'empty certificate_file accepted';
  exception when check_violation then null; end;
  begin
    insert into public.achievement_certificates (achievement_id, certificate_file) values ('00000000-0000-4000-8000-000000000722', repeat('a', 501));
    raise exception 'certificate_file longer than 500 accepted';
  exception when check_violation then null; end;
  if has_table_privilege('anon', 'public.achievement_certificates', 'SELECT') then
    raise exception 'anon must not read achievement_certificates (D02)';
  end if;
  -- D13: tidak ada grant tulis untuk anon/authenticated; service_role penuh
  if exists (
    select from unnest(array['competitions','achievements','achievement_certificates','achievement_members','projects','project_members']) t,
      unnest(array['anon','authenticated']) r,
      unnest(array['INSERT','UPDATE','DELETE','TRUNCATE']) p
    where has_table_privilege(r, format('public.%I', t), p)
  ) then
    raise exception 'anon/authenticated must not have write privileges on content tables (D13)';
  end if;
  -- D13/#31: service_role melewati RLS, jadi DML langsung = mutation tanpa audit. Hanya SELECT.
  if exists (
    select from unnest(array['competitions','achievements','achievement_certificates','achievement_members','projects','project_members']) t
    where not has_table_privilege('service_role', format('public.%I', t), 'SELECT')
      or has_table_privilege('service_role', format('public.%I', t), 'INSERT')
      or has_table_privilege('service_role', format('public.%I', t), 'UPDATE')
      or has_table_privilege('service_role', format('public.%I', t), 'DELETE')
  ) then
    raise exception 'service_role must have SELECT only on content tables (D13)';
  end if;
  -- D02 & D21: tautan member_id tidak terbaca anon maupun authenticated non-admin secara langsung
  if has_column_privilege('anon', 'public.achievement_members', 'member_id', 'SELECT')
     or has_column_privilege('anon', 'public.project_members', 'member_id', 'SELECT') then
    raise exception 'anon must not read member_id (D02)';
  end if;
  if has_column_privilege('authenticated', 'public.achievement_members', 'member_id', 'SELECT')
     or has_column_privilege('authenticated', 'public.project_members', 'member_id', 'SELECT') then
    raise exception 'authenticated direct table select on member_id must be revoked (D21)';
  end if;
  -- View admin_*_members hanya SELECT untuk authenticated; tidak ada DML untuk role mana pun
  if exists (
    select from unnest(array['admin_achievement_members','admin_project_members']) v,
      unnest(array['anon','authenticated','service_role']) r,
      unnest(array['INSERT','UPDATE','DELETE','TRUNCATE']) p
    where has_table_privilege(r, format('public.%I', v), p)
  ) then
    raise exception 'admin_*_members views must not allow DML for any client/service role';
  end if;
  if has_table_privilege('anon', 'public.admin_achievement_members', 'SELECT')
     or has_table_privilege('anon', 'public.admin_project_members', 'SELECT')
     or has_table_privilege('service_role', 'public.admin_achievement_members', 'SELECT')
     or has_table_privilege('service_role', 'public.admin_project_members', 'SELECT') then
    raise exception 'anon/service_role must not have SELECT on admin_*_members views';
  end if;
  -- Helper pelepasan media privat tidak boleh punya EXECUTE untuk role client/service
  if exists (
    select from unnest(array['anon','authenticated','service_role']) r
    where has_function_privilege(r, 'private.release_content_media(text,text,uuid)', 'EXECUTE')
       or has_function_privilege(r, 'private.release_content_media_for_record(text[],uuid)', 'EXECUTE')
  ) then
    raise exception 'private media release helpers must not be executable by client/service roles';
  end if;
end$$;

-- anon: hanya PUBLISHED; anggota hanya dari induk PUBLISHED; RPC mutasi dan DML view ditolak
set local role anon;
do $$
begin
  if (select count(*) from public.competitions) <> 1 then raise exception 'anon must see only published competitions'; end if;
  if (select count(*) from public.achievements) <> 1 then raise exception 'anon must see only published achievements'; end if;
  if (select count(*) from public.projects) <> 1 then raise exception 'anon must see only published projects'; end if;
  if (select count(*) from public.achievement_members) <> 2 then raise exception 'anon must see only members of published achievements'; end if;
  if (select count(*) from public.project_members) <> 1 then raise exception 'anon must see only members of published projects'; end if;

  begin
    insert into public.admin_achievement_members (achievement_id, member_name) values ('00000000-0000-4000-8000-000000000721', 'Bypass');
    raise exception 'anon must not insert through admin_achievement_members';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.admin_project_members (project_id, member_name) values ('00000000-0000-4000-8000-000000000731', 'Bypass');
    raise exception 'anon must not insert through admin_project_members';
  exception when insufficient_privilege then null; end;

  begin
    perform public.create_competition('{"title":"X","slug":"x","organizer":"X"}'::jsonb);
    raise exception 'anon must not execute create_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_competition('00000000-0000-4000-8000-000000000712'::uuid);
    raise exception 'anon must not execute publish_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.delete_competition('00000000-0000-4000-8000-000000000712'::uuid);
    raise exception 'anon must not execute delete_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_competition('00000000-0000-4000-8000-000000000711'::uuid);
    raise exception 'anon must not execute archive_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_achievement('00000000-0000-4000-8000-000000000721'::uuid);
    raise exception 'anon must not execute archive_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_project('00000000-0000-4000-8000-000000000731'::uuid);
    raise exception 'anon must not execute archive_project';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- service_role: tidak boleh DML lewat view maupun memanggil RPC admin konten
set local role service_role;
do $$
begin
  begin
    insert into public.admin_achievement_members (achievement_id, member_name) values ('00000000-0000-4000-8000-000000000721', 'Bypass');
    raise exception 'service_role must not insert through admin_achievement_members';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.admin_project_members (project_id, member_name) values ('00000000-0000-4000-8000-000000000731', 'Bypass');
    raise exception 'service_role must not insert through admin_project_members';
  exception when insufficient_privilege then null; end;
  begin
    perform public.create_competition('{"title":"X","slug":"x","organizer":"X"}'::jsonb);
    raise exception 'service_role must not execute create_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_competition('00000000-0000-4000-8000-000000000711'::uuid);
    raise exception 'service_role must not execute archive_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_achievement('00000000-0000-4000-8000-000000000721'::uuid);
    raise exception 'service_role must not execute archive_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_project('00000000-0000-4000-8000-000000000731'::uuid);
    raise exception 'service_role must not execute archive_project';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- authenticated non-admin: baris sama dengan publik; sertifikat dan member_id tidak terbaca (D21 ditutup)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002"}', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.competitions) <> 1 then raise exception 'non-admin must see only published competitions'; end if;
  if (select count(*) from public.achievements) <> 1 then raise exception 'non-admin must see only published achievements'; end if;
  if (select count(*) from public.projects) <> 1 then raise exception 'non-admin must see only published projects'; end if;
  if (select count(*) from public.achievement_members) <> 2 then raise exception 'non-admin must see only members of published achievements'; end if;
  if (select count(*) from public.project_members) <> 1 then raise exception 'non-admin must see only members of published projects'; end if;
  if (select count(*) from public.achievement_certificates) <> 0 then raise exception 'non-admin must not read achievement certificates'; end if;

  -- D21: non-admin tidak membaca member_id langsung dari tabel
  begin
    perform member_id from public.achievement_members;
    raise exception 'non-admin must not read member_id directly from achievement_members (D21)';
  exception when insufficient_privilege then null; end;

  begin
    perform member_id from public.project_members;
    raise exception 'non-admin must not read member_id directly from project_members (D21)';
  exception when insufficient_privilege then null; end;

  -- D21: admin view mengembalikan 0 baris untuk non-admin dan menolak INSERT/UPDATE/DELETE
  if (select count(*) from public.admin_achievement_members) <> 0 then raise exception 'non-admin must see 0 rows in admin_achievement_members'; end if;
  if (select count(*) from public.admin_project_members) <> 0 then raise exception 'non-admin must see 0 rows in admin_project_members'; end if;

  begin
    insert into public.admin_achievement_members (achievement_id, member_name) values ('00000000-0000-4000-8000-000000000721', 'Bypass');
    raise exception 'non-admin must not insert through admin_achievement_members';
  exception when insufficient_privilege then null; end;
  begin
    update public.admin_achievement_members set role = 'Hack';
    raise exception 'non-admin must not update through admin_achievement_members';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.admin_achievement_members;
    raise exception 'non-admin must not delete through admin_achievement_members';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.admin_project_members (project_id, member_name) values ('00000000-0000-4000-8000-000000000731', 'Bypass');
    raise exception 'non-admin must not insert through admin_project_members';
  exception when insufficient_privilege then null; end;
  begin
    update public.admin_project_members set role = 'Hack';
    raise exception 'non-admin must not update through admin_project_members';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.admin_project_members;
    raise exception 'non-admin must not delete through admin_project_members';
  exception when insufficient_privilege then null; end;

  -- Non-admin ditolak saat memanggil RPC mutasi
  begin
    perform public.create_competition('{"title":"X","slug":"x","organizer":"X"}'::jsonb);
    raise exception 'non-admin must not execute create_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_competition('00000000-0000-4000-8000-000000000712'::uuid);
    raise exception 'non-admin must not execute publish_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.delete_competition('00000000-0000-4000-8000-000000000712'::uuid);
    raise exception 'non-admin must not execute delete_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.get_admin_achievement('00000000-0000-4000-8000-000000000721'::uuid);
    raise exception 'non-admin must not execute get_admin_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.update_competition('00000000-0000-4000-8000-000000000712'::uuid, '{"title":"X"}'::jsonb);
    raise exception 'non-admin must not execute update_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.create_achievement('{"title":"X","slug":"x","competition_name":"C","ranking":"1","achievement_date":"2026-01-01"}'::jsonb);
    raise exception 'non-admin must not execute create_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.update_achievement('00000000-0000-4000-8000-000000000721'::uuid, '{"title":"X"}'::jsonb);
    raise exception 'non-admin must not execute update_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_achievement('00000000-0000-4000-8000-000000000721'::uuid);
    raise exception 'non-admin must not execute publish_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.delete_achievement('00000000-0000-4000-8000-000000000721'::uuid);
    raise exception 'non-admin must not execute delete_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.create_project('{"title":"X","slug":"x","summary":"S"}'::jsonb);
    raise exception 'non-admin must not execute create_project';
  exception when insufficient_privilege then null; end;
  begin
    perform public.update_project('00000000-0000-4000-8000-000000000731'::uuid, '{"title":"X"}'::jsonb);
    raise exception 'non-admin must not execute update_project';
  exception when insufficient_privilege then null; end;
  begin
    perform public.publish_project('00000000-0000-4000-8000-000000000731'::uuid);
    raise exception 'non-admin must not execute publish_project';
  exception when insufficient_privilege then null; end;
  begin
    perform public.delete_project('00000000-0000-4000-8000-000000000731'::uuid);
    raise exception 'non-admin must not execute delete_project';
  exception when insufficient_privilege then null; end;
  begin
    perform public.get_admin_project('00000000-0000-4000-8000-000000000731'::uuid);
    raise exception 'non-admin must not execute get_admin_project';
  exception when insufficient_privilege then null; end;
  -- Issue #89: non-admin ditolak memanggil archive_* baik pada status PUBLISHED maupun jalur idempoten ARCHIVED
  begin
    perform public.archive_competition('00000000-0000-4000-8000-000000000711'::uuid);
    raise exception 'non-admin must not execute archive_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_competition('00000000-0000-4000-8000-000000000713'::uuid);
    raise exception 'non-admin must not execute idempotent archive_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_achievement('00000000-0000-4000-8000-000000000721'::uuid);
    raise exception 'non-admin must not execute archive_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_achievement('00000000-0000-4000-8000-000000000723'::uuid);
    raise exception 'non-admin must not execute idempotent archive_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_project('00000000-0000-4000-8000-000000000731'::uuid);
    raise exception 'non-admin must not execute archive_project';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_project('00000000-0000-4000-8000-000000000733'::uuid);
    raise exception 'non-admin must not execute idempotent archive_project';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- Fixtures media intents untuk pengujian validasi media di mutasi admin
insert into private.upload_intents (
  id, owner_id, category, kind, public_id, preset, max_bytes,
  issued_at, expires_at, cleanup_not_before, status, cleanup_status,
  asset_id, version, format, bytes, width, height
) values
  ('00000000-0000-4000-8000-000000000901', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000901', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-poster-901', 1, 'png', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000902', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000902', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-thumb-902', 1, 'jpg', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000903', '00000000-0000-4000-8000-000000000001', 'certificate', 'pdf', 'uvics/pending/00000000-0000-4000-8000-000000000903', 'uvics_pdf_10mb_v1', 10485760, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-cert-903', 1, 'pdf', 5000, 0, 0),
  ('00000000-0000-4000-8000-000000000904', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000904', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'PENDING', 'HELD', null, null, null, null, null, null),
  ('00000000-0000-4000-8000-000000000905', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000905', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-thumb-905', 1, 'jpg', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000906', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000906', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'CLEANED', 'asset-cleaned-906', 1, 'png', 1000, 100, 100);

-- Media publik untuk skenario publish_* yang sudah ada (#88 mewajibkan PUBLIC sebelum terbit)
update private.upload_intents
set publication_status = 'PUBLIC',
    published_public_id = 'uvics/published/' || id::text,
    published_asset_id = 'pub-' || id::text,
    published_version = 1
where id in (
  '00000000-0000-4000-8000-000000000901',
  '00000000-0000-4000-8000-000000000902',
  '00000000-0000-4000-8000-000000000905'
);

-- admin aktif: membaca draft/arsip, mutasi lewat RPC ter-audit, validasi media, penutupan D21
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  c_res jsonb;
  c_id uuid;
  a_res jsonb;
  a_id uuid;
  p_res jsonb;
  p_id uuid;
  audit_rec public.audit_logs;
  admin_ach jsonb;
  admin_proj jsonb;
begin
  -- 1. Verifikasi pembacaan awal admin aktif
  if (select count(*) from public.competitions) <> 4 then raise exception 'active admin must read all competitions'; end if;
  if (select count(*) from public.achievements) <> 3 then raise exception 'active admin must read all achievements'; end if;
  if (select count(*) from public.projects) <> 3 then raise exception 'active admin must read all projects'; end if;
  if (select count(*) from public.achievement_certificates) <> 1 then raise exception 'active admin must read achievement certificates'; end if;

  -- D21: admin membaca view admin_achievement_members dan admin_project_members lengkap dengan member_id
  if (select count(*) from public.admin_achievement_members) <> 3 then raise exception 'admin must read all rows from admin_achievement_members'; end if;
  if (select count(*) from public.admin_achievement_members where member_id is not null) <> 1 then raise exception 'admin must see member_id in admin_achievement_members'; end if;
  if (select count(*) from public.admin_project_members) <> 2 then raise exception 'admin must read all rows from admin_project_members'; end if;

  -- D13: admin aktif tetap dilarang INSERT/UPDATE/DELETE lewat view admin_*_members (tanpa audit)
  begin
    insert into public.admin_achievement_members (achievement_id, member_name) values ('00000000-0000-4000-8000-000000000721', 'Bypass');
    raise exception 'active admin must not insert through admin_achievement_members without audit';
  exception when insufficient_privilege then null; end;
  begin
    update public.admin_achievement_members set role = 'Hack';
    raise exception 'active admin must not update through admin_achievement_members without audit';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.admin_achievement_members;
    raise exception 'active admin must not delete through admin_achievement_members without audit';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.admin_project_members (project_id, member_name) values ('00000000-0000-4000-8000-000000000731', 'Bypass');
    raise exception 'active admin must not insert through admin_project_members without audit';
  exception when insufficient_privilege then null; end;
  begin
    update public.admin_project_members set role = 'Hack';
    raise exception 'active admin must not update through admin_project_members without audit';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.admin_project_members;
    raise exception 'active admin must not delete through admin_project_members without audit';
  exception when insufficient_privilege then null; end;

  -- D13: direct update tetap dilarang
  begin
    update public.competitions set featured = true;
    raise exception 'direct competition update must go through an audited RPC (D13)';
  exception when insufficient_privilege then null; end;

  -- 2. Competitions: Create -> Invalid Media -> Update -> Publish -> Delete
  -- Validasi media: intent berstatus PENDING, CLEANED, atau public_id mentah harus ditolak
  begin
    perform public.create_competition(jsonb_build_object(
      'title', 'Pending Poster Comp',
      'slug', 'pending-poster-comp',
      'organizer', 'Org',
      'poster', '00000000-0000-4000-8000-000000000904'
    ));
    raise exception 'pending upload intent accepted for poster';
  exception when sqlstate '22023' then null; end;

  begin
    perform public.create_competition(jsonb_build_object(
      'title', 'Cleaned Poster Comp',
      'slug', 'cleaned-poster-comp',
      'organizer', 'Org',
      'poster', '00000000-0000-4000-8000-000000000906'
    ));
    raise exception 'cleaned upload intent accepted for poster';
  exception when sqlstate '22023' then null; end;

  begin
    perform public.create_competition(jsonb_build_object(
      'title', 'Raw PublicId Comp',
      'slug', 'raw-publicid-comp',
      'organizer', 'Org',
      'poster', 'uvics/pending/00000000-0000-4000-8000-000000000901'
    ));
    raise exception 'raw public_id accepted for poster';
  exception when sqlstate '22023' then null; end;

  -- Create competition dengan media COMPLETED (meski mengirim publication_status = PUBLISHED, tetap tersimpan DRAFT)
  c_res := public.create_competition(jsonb_build_object(
    'title', 'New Audited Comp',
    'slug', 'new-audited-comp',
    'organizer', 'Himpunan',
    'level', 'NASIONAL',
    'registration_url', 'https://uvics.id/register-v1',
    'poster', '00000000-0000-4000-8000-000000000901',
    'publication_status', 'PUBLISHED',
    'featured', true
  ));
  c_id := (c_res->>'id')::uuid;
  if c_res->>'publication_status' is distinct from 'DRAFT' then
    raise exception 'create_competition must always initialize publication_status as DRAFT';
  end if;

  select * into strict audit_rec from public.audit_logs
  where action = 'COMPETITION_CREATED' and entity_id = c_id;
  if audit_rec.actor_id is distinct from '00000000-0000-4000-8000-000000000001'::uuid
     or audit_rec.old_values is distinct from '{}'::jsonb
     or audit_rec.new_values->>'title' is distinct from 'New Audited Comp'
     or audit_rec.new_values->>'slug' is distinct from 'new-audited-comp'
     or audit_rec.new_values->>'registration_url' is distinct from 'https://uvics.id/register-v1'
     or not (audit_rec.new_values ? 'guidebook_url')
     or audit_rec.new_values->'guidebook_url' is distinct from 'null'::jsonb then
    raise exception 'COMPETITION_CREATED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- Patch yang bukan objek JSON harus ditolak 23514 (tidak boleh mengosongkan poster lewat array)
  begin
    perform public.update_competition(c_id, '["poster"]'::jsonb);
    raise exception 'non-object competition patch accepted';
  exception when check_violation then null; end;

  -- Update tanpa perubahan kolom tidak menggeser updated_at dan tidak menulis audit
  perform public.update_competition(c_id, jsonb_build_object(
    'title', 'New Audited Comp',
    'publication_status', 'PUBLISHED'
  ));
  if exists (select from public.audit_logs where action = 'COMPETITION_UPDATED' and entity_id = c_id) then
    raise exception 'no-op update_competition must not write audit log';
  end if;

  -- Update competition (publication_status diabaikan, URL lama & baru serta changed_fields tercatat di audit)
  c_res := public.update_competition(c_id, jsonb_build_object(
    'title', 'Updated Audited Comp',
    'description', 'Deskripsi lomba',
    'registration_url', 'https://uvics.id/register-v2',
    'guidebook_url', 'https://uvics.id/guidebook',
    'publication_status', 'PUBLISHED'
  ));
  if (select title from public.competitions where id = c_id) is distinct from 'Updated Audited Comp' then
    raise exception 'update_competition title failed';
  end if;
  if (select publication_status from public.competitions where id = c_id) is distinct from 'DRAFT' then
    raise exception 'update_competition must not modify publication_status';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'COMPETITION_UPDATED' and entity_id = c_id;
  if audit_rec.old_values->>'title' is distinct from 'New Audited Comp'
     or audit_rec.new_values->>'title' is distinct from 'Updated Audited Comp'
     or audit_rec.old_values->>'slug' is distinct from 'new-audited-comp'
     or audit_rec.new_values->>'slug' is distinct from 'new-audited-comp'
     or audit_rec.old_values->>'registration_url' is distinct from 'https://uvics.id/register-v1'
     or audit_rec.new_values->>'registration_url' is distinct from 'https://uvics.id/register-v2'
     or not (audit_rec.old_values ? 'guidebook_url')
     or audit_rec.old_values->'guidebook_url' is distinct from 'null'::jsonb
     or audit_rec.new_values->>'guidebook_url' is distinct from 'https://uvics.id/guidebook'
     or audit_rec.new_values->'changed_fields' is distinct from '["description","guidebook_url","registration_url","title"]'::jsonb then
    raise exception 'COMPETITION_UPDATED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- Publish competition
  perform public.publish_competition(c_id);
  if (select publication_status from public.competitions where id = c_id) is distinct from 'PUBLISHED' then
    raise exception 'publish_competition failed';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'COMPETITION_PUBLISHED' and entity_id = c_id;
  if audit_rec.old_values is distinct from '{"publication_status":"DRAFT"}'::jsonb
     or audit_rec.new_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb then
    raise exception 'COMPETITION_PUBLISHED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- Delete competition
  perform public.delete_competition(c_id);
  if exists (select from public.competitions where id = c_id) then
    raise exception 'delete_competition failed';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'COMPETITION_DELETED' and entity_id = c_id;
  if audit_rec.old_values is distinct from '{"title":"Updated Audited Comp","slug":"new-audited-comp"}'::jsonb
     or audit_rec.new_values is distinct from '{}'::jsonb then
    raise exception 'COMPETITION_DELETED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- 3. Achievements: Create (dengan cover_image, certificate_file, members) -> Update -> Publish -> Delete
  -- Validasi media sertifikat: kategori bukan certificate harus ditolak
  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Bad Cert Ach',
      'slug', 'bad-cert-ach',
      'competition_name', 'Lomba',
      'ranking', '1',
      'achievement_date', '2026-03-01',
      'certificate_file', '00000000-0000-4000-8000-000000000901' -- poster, bukan certificate
    ));
    raise exception 'poster category accepted for certificate';
  exception when sqlstate '22023' then null; end;

  -- members di create_* setara update_*: bukan array atau baris bukan objek ditolak 23514; null = tanpa member
  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Object Members Ach', 'slug', 'object-members-ach', 'competition_name', 'C', 'ranking', '1', 'achievement_date', '2026-03-01',
      'members', jsonb_build_object('member_name', 'X')
    ));
    raise exception 'create_achievement accepted non-array members';
  exception when check_violation then null; end;
  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Scalar Member Ach', 'slug', 'scalar-member-ach', 'competition_name', 'C', 'ranking', '1', 'achievement_date', '2026-03-01',
      'members', jsonb_build_array('X')
    ));
    raise exception 'create_achievement accepted non-object member row';
  exception when check_violation then null; end;
  a_res := public.create_achievement(jsonb_build_object(
    'title', 'Null Members Ach', 'slug', 'null-members-ach', 'competition_name', 'C', 'ranking', '1', 'achievement_date', '2026-03-01',
    'members', null
  ));
  if exists (select from public.achievement_members where achievement_id = (a_res->>'id')::uuid) then
    raise exception 'create_achievement with null members must create no members';
  end if;

  a_res := public.create_achievement(jsonb_build_object(
    'title', 'New Audited Ach',
    'slug', 'new-audited-ach',
    'competition_name', 'Gemastik',
    'ranking', 'Juara 1',
    'achievement_date', '2026-03-01',
    'cover_image', '00000000-0000-4000-8000-000000000902',
    'certificate_file', '00000000-0000-4000-8000-000000000903',
    'publication_status', 'PUBLISHED',
    'members', jsonb_build_array(
      jsonb_build_object('member_id', '00000000-0000-4000-8000-000000000701', 'role', 'Leader'),
      jsonb_build_object('member_name', 'Peserta Eksternal', 'role', 'Member')
    )
  ));
  a_id := (a_res->>'id')::uuid;
  if a_res->>'publication_status' is distinct from 'DRAFT' then
    raise exception 'create_achievement must always initialize publication_status as DRAFT';
  end if;

  select * into strict audit_rec from public.audit_logs
  where action = 'ACHIEVEMENT_CREATED' and entity_id = a_id;
  if audit_rec.old_values is distinct from '{}'::jsonb
     or audit_rec.new_values is distinct from '{"title":"New Audited Ach","slug":"new-audited-ach"}'::jsonb then
    raise exception 'ACHIEVEMENT_CREATED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- Verifikasi relasi sertifikat dan members
  if (select certificate_file from public.achievement_certificates where achievement_id = a_id) is distinct from '00000000-0000-4000-8000-000000000903' then
    raise exception 'achievement_certificates insert failed';
  end if;
  if (select count(*) from public.achievement_members where achievement_id = a_id) <> 2 then
    raise exception 'achievement_members insert failed';
  end if;

  -- get_admin_achievement mengembalikan detail lengkap dengan certificate dan members
  admin_ach := public.get_admin_achievement(a_id);
  if admin_ach->>'certificate_file' is distinct from '00000000-0000-4000-8000-000000000903'
     or jsonb_array_length(admin_ach->'members') is distinct from 2 then
    raise exception 'get_admin_achievement result mismatch';
  end if;

  -- Patch bukan objek ditolak 23514; members: null tanpa perubahan tidak menulis audit
  begin
    perform public.update_achievement(a_id, '["cover_image"]'::jsonb);
    raise exception 'non-object achievement patch accepted';
  exception when check_violation then null; end;

  perform public.update_achievement(a_id, '{"members": null}'::jsonb);
  if exists (select from public.audit_logs where action = 'ACHIEVEMENT_UPDATED' and entity_id = a_id) then
    raise exception 'no-op update_achievement must not write audit log';
  end if;

  -- Update achievement (audit mencatat changed_fields tanpa nama member)
  a_res := public.update_achievement(a_id, jsonb_build_object(
    'ranking', 'Juara Umum',
    'publication_status', 'PUBLISHED',
    'members', jsonb_build_array(
      jsonb_build_object('member_id', '00000000-0000-4000-8000-000000000701', 'role', 'Solo'),
      jsonb_build_object('member_name', 'Nama Rahasia Audit', 'role', 'Co')
    )
  ));
  if (select count(*) from public.achievement_members where achievement_id = a_id) <> 2 then
    raise exception 'achievement_members replace update failed';
  end if;
  if (select publication_status from public.achievements where id = a_id) is distinct from 'DRAFT' then
    raise exception 'update_achievement must not modify publication_status';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'ACHIEVEMENT_UPDATED' and entity_id = a_id;
  if audit_rec.old_values->>'title' is distinct from 'New Audited Ach'
     or audit_rec.old_values->>'slug' is distinct from 'new-audited-ach'
     or audit_rec.new_values->>'title' is distinct from 'New Audited Ach'
     or audit_rec.new_values->>'slug' is distinct from 'new-audited-ach'
     or audit_rec.new_values->'changed_fields' is distinct from '["members","ranking"]'::jsonb
     or audit_rec.new_values ? 'changed'
     or audit_rec.new_values::text like '%Nama Rahasia Audit%'
     or audit_rec.old_values::text like '%Peserta Eksternal%' then
    raise exception 'ACHIEVEMENT_UPDATED audit log mismatch or leaked member name: %', to_jsonb(audit_rec);
  end if;

  -- Publish achievement
  perform public.publish_achievement(a_id);
  if (select publication_status from public.achievements where id = a_id) is distinct from 'PUBLISHED' then
    raise exception 'publish_achievement failed';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'ACHIEVEMENT_PUBLISHED' and entity_id = a_id;
  if audit_rec.old_values is distinct from '{"publication_status":"DRAFT"}'::jsonb
     or audit_rec.new_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb then
    raise exception 'ACHIEVEMENT_PUBLISHED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- Media intent 902 yang masih terikat ke achievement aktif harus ditolak bila dipakai project
  begin
    perform public.create_project(jsonb_build_object(
      'title', 'Reused Media Project',
      'slug', 'reused-media-project',
      'summary', 'Ringkasan',
      'cover_image', '00000000-0000-4000-8000-000000000902'
    ));
    raise exception 'upload intent already bound to another record accepted';
  exception when sqlstate '22023' then null; end;

  -- Delete achievement (cascade ke sertifikat dan anggota)
  perform public.delete_achievement(a_id);
  if exists (select from public.achievements where id = a_id)
     or exists (select from public.achievement_certificates where achievement_id = a_id)
     or exists (select from public.achievement_members where achievement_id = a_id) then
    raise exception 'delete_achievement cascade failed';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'ACHIEVEMENT_DELETED' and entity_id = a_id;
  if audit_rec.old_values is distinct from '{"title":"New Audited Ach","slug":"new-audited-ach"}'::jsonb
     or audit_rec.new_values is distinct from '{}'::jsonb then
    raise exception 'ACHIEVEMENT_DELETED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- 4. Projects: Create -> Update -> Publish -> Delete

  begin
    perform public.create_project(jsonb_build_object(
      'title', 'Object Members Project', 'slug', 'object-members-project', 'summary', 'S',
      'members', jsonb_build_object('member_name', 'X')
    ));
    raise exception 'create_project accepted non-array members';
  exception when check_violation then null; end;
  begin
    perform public.create_project(jsonb_build_object(
      'title', 'Scalar Member Project', 'slug', 'scalar-member-project', 'summary', 'S',
      'members', jsonb_build_array('X')
    ));
    raise exception 'create_project accepted non-object member row';
  exception when check_violation then null; end;
  p_res := public.create_project(jsonb_build_object(
    'title', 'Null Members Project', 'slug', 'null-members-project', 'summary', 'S',
    'members', null
  ));
  if exists (select from public.project_members where project_id = (p_res->>'id')::uuid) then
    raise exception 'create_project with null members must create no members';
  end if;

  p_res := public.create_project(jsonb_build_object(
    'title', 'New Audited Project',
    'slug', 'new-audited-project',
    'summary', 'Ringkasan proyek ter-audit',
    'cover_image', '00000000-0000-4000-8000-000000000905',
    'project_url', 'https://uvics.id/proj-v1',
    'publication_status', 'PUBLISHED',
    'members', jsonb_build_array(
      jsonb_build_object('member_id', '00000000-0000-4000-8000-000000000702', 'role', 'Lead Developer')
    )
  ));
  p_id := (p_res->>'id')::uuid;
  if p_res->>'publication_status' is distinct from 'DRAFT' then
    raise exception 'create_project must always initialize publication_status as DRAFT';
  end if;

  select * into strict audit_rec from public.audit_logs
  where action = 'PROJECT_CREATED' and entity_id = p_id;
  if audit_rec.old_values is distinct from '{}'::jsonb
     or audit_rec.new_values->>'title' is distinct from 'New Audited Project'
     or audit_rec.new_values->>'slug' is distinct from 'new-audited-project'
     or audit_rec.new_values->>'project_url' is distinct from 'https://uvics.id/proj-v1'
     or not (audit_rec.new_values ? 'repository_url')
     or audit_rec.new_values->'repository_url' is distinct from 'null'::jsonb then
    raise exception 'PROJECT_CREATED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  admin_proj := public.get_admin_project(p_id);
  if admin_proj->>'title' is distinct from 'New Audited Project'
     or jsonb_array_length(admin_proj->'members') is distinct from 1 then
    raise exception 'get_admin_project result mismatch';
  end if;

  -- Patch bukan objek ditolak 23514; no-op update tidak menulis audit
  begin
    perform public.update_project(p_id, '["cover_image"]'::jsonb);
    raise exception 'non-object project patch accepted';
  exception when check_violation then null; end;

  perform public.update_project(p_id, '{"members": null}'::jsonb);
  if exists (select from public.audit_logs where action = 'PROJECT_UPDATED' and entity_id = p_id) then
    raise exception 'no-op update_project must not write audit log';
  end if;

  -- Update project (URL lama & baru serta changed_fields tercatat di audit, tanpa nama member)
  p_res := public.update_project(p_id, jsonb_build_object(
    'title', 'Updated Project Title',
    'project_url', 'https://uvics.id/proj-v2',
    'repository_url', 'https://github.com/uvics/proj',
    'publication_status', 'PUBLISHED',
    'members', jsonb_build_array(
      jsonb_build_object('member_name', 'Kontributor Rahasia', 'role', 'Dev')
    )
  ));
  if (select publication_status from public.projects where id = p_id) is distinct from 'DRAFT' then
    raise exception 'update_project must not modify publication_status';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'PROJECT_UPDATED' and entity_id = p_id;
  if audit_rec.old_values->>'title' is distinct from 'New Audited Project'
     or audit_rec.old_values->>'slug' is distinct from 'new-audited-project'
     or audit_rec.old_values->>'project_url' is distinct from 'https://uvics.id/proj-v1'
     or not (audit_rec.old_values ? 'repository_url')
     or audit_rec.old_values->'repository_url' is distinct from 'null'::jsonb
     or audit_rec.new_values->>'title' is distinct from 'Updated Project Title'
     or audit_rec.new_values->>'slug' is distinct from 'new-audited-project'
     or audit_rec.new_values->>'project_url' is distinct from 'https://uvics.id/proj-v2'
     or audit_rec.new_values->>'repository_url' is distinct from 'https://github.com/uvics/proj'
     or audit_rec.new_values->'changed_fields' is distinct from '["members","project_url","repository_url","title"]'::jsonb
     or audit_rec.new_values ? 'changed'
     or audit_rec.new_values::text like '%Kontributor Rahasia%' then
    raise exception 'PROJECT_UPDATED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- Publish project
  perform public.publish_project(p_id);
  if (select publication_status from public.projects where id = p_id) is distinct from 'PUBLISHED' then
    raise exception 'publish_project failed';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'PROJECT_PUBLISHED' and entity_id = p_id;
  if audit_rec.old_values is distinct from '{"publication_status":"DRAFT"}'::jsonb
     or audit_rec.new_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb then
    raise exception 'PROJECT_PUBLISHED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- Delete project
  perform public.delete_project(p_id);
  if exists (select from public.projects where id = p_id)
     or exists (select from public.project_members where project_id = p_id) then
    raise exception 'delete_project cascade failed';
  end if;
  select * into strict audit_rec from public.audit_logs
  where action = 'PROJECT_DELETED' and entity_id = p_id;
  if audit_rec.old_values is distinct from '{"title":"Updated Project Title","slug":"new-audited-project"}'::jsonb
     or audit_rec.new_values is distinct from '{}'::jsonb then
    raise exception 'PROJECT_DELETED audit log mismatch: %', to_jsonb(audit_rec);
  end if;

  -- 5. P0002 saat ID tidak ditemukan
  begin
    perform public.publish_competition(gen_random_uuid());
    raise exception 'missing competition reported success';
  exception when no_data_found then null; end;

  begin
    perform public.update_achievement(gen_random_uuid(), '{"title":"X"}'::jsonb);
    raise exception 'missing achievement update reported success';
  exception when no_data_found then null; end;

  begin
    perform public.delete_project(gen_random_uuid());
    raise exception 'missing project delete reported success';
  exception when no_data_found then null; end;
end$$;
reset role;

-- Verifikasi seluruh intent record yang sudah dihapus telah dilepas (Issue #86), namun tetap menghormati cleanup_not_before
do $$
declare
  v_intent uuid;
begin
  foreach v_intent in array array[
    '00000000-0000-4000-8000-000000000901'::uuid,
    '00000000-0000-4000-8000-000000000902'::uuid,
    '00000000-0000-4000-8000-000000000903'::uuid,
    '00000000-0000-4000-8000-000000000905'::uuid
  ] loop
    if (select reference_type from private.upload_intents where id = v_intent) is not null
       or (select reference_id from private.upload_intents where id = v_intent) is not null then
      raise exception 'deleted record intent % was not released', v_intent;
    end if;
    -- Aturan replay horizon 65 menit tetap berlaku meskipun ikatan sudah dilepas
    begin
      perform private.claim_media_cleanup(v_intent);
      raise exception 'early cleanup allowed before cleanup_not_before for %', v_intent;
    exception when check_violation then null; end;
  end loop;
end$$;

-- 7. Issue #86: Pelepasan intent media yatim pada update_* dan delete_* (termasuk proteksi PUBLISHING & record lain)
insert into private.upload_intents (
  id, owner_id, category, kind, public_id, preset, max_bytes,
  issued_at, expires_at, cleanup_not_before, status, cleanup_status,
  asset_id, version, format, bytes, width, height
) values
  ('00000000-0000-4000-8000-000000000911', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000911', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-911', 1, 'png', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000912', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000912', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-912', 1, 'png', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000913', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000913', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-913', 1, 'jpg', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000914', '00000000-0000-4000-8000-000000000001', 'certificate', 'pdf', 'uvics/pending/00000000-0000-4000-8000-000000000914', 'uvics_pdf_10mb_v1', 10485760, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-914', 1, 'pdf', 5000, 0, 0),
  ('00000000-0000-4000-8000-000000000915', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000915', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-915', 1, 'jpg', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000916', '00000000-0000-4000-8000-000000000001', 'certificate', 'pdf', 'uvics/pending/00000000-0000-4000-8000-000000000916', 'uvics_pdf_10mb_v1', 10485760, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-916', 1, 'pdf', 5000, 0, 0),
  ('00000000-0000-4000-8000-000000000917', '00000000-0000-4000-8000-000000000001', 'certificate', 'pdf', 'uvics/pending/00000000-0000-4000-8000-000000000917', 'uvics_pdf_10mb_v1', 10485760, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-917', 1, 'pdf', 5000, 0, 0),
  ('00000000-0000-4000-8000-000000000918', '00000000-0000-4000-8000-000000000001', 'gallery', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000918', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-918', 1, 'webp', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000919', '00000000-0000-4000-8000-000000000001', 'gallery', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000919', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-919', 1, 'webp', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000920', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000920', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-920', 1, 'png', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000921', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000921', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-921', 1, 'png', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000922', '00000000-0000-4000-8000-000000000001', 'thumbnail', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000922', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-922', 1, 'jpg', 1000, 100, 100),
  ('00000000-0000-4000-8000-000000000923', '00000000-0000-4000-8000-000000000001', 'certificate', 'pdf', 'uvics/pending/00000000-0000-4000-8000-000000000923', 'uvics_pdf_10mb_v1', 10485760, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-923', 1, 'pdf', 5000, 0, 0),
  ('00000000-0000-4000-8000-000000000924', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000000924', 'uvics_image_5mb_v1', 5242880, statement_timestamp() - interval '2 hours', statement_timestamp() - interval '1 hour', statement_timestamp() - interval '55 minutes', 'COMPLETED', 'HELD', 'asset-rel-924', 1, 'png', 1000, 100, 100);

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  comp_id uuid;
  ach_id uuid;
  audit_rec public.audit_logs;
begin
  -- 7a. Competition: ganti poster (911 -> 912) sambil record masih ada
  comp_id := (public.create_competition(jsonb_build_object(
    'title', 'Release Comp', 'slug', 'release-comp', 'organizer', 'UVICS',
    'poster', '00000000-0000-4000-8000-000000000911'
  ))->>'id')::uuid;
  perform public.update_competition(comp_id, jsonb_build_object('poster', '00000000-0000-4000-8000-000000000912'));
  perform set_config('uvics.test_comp_id', comp_id::text, true);

  -- 7b. Achievement: ganti cover_image & certificate_file (913 -> 915, 914 -> 916) sambil record masih ada
  ach_id := (public.create_achievement(jsonb_build_object(
    'title', 'Release Ach', 'slug', 'release-ach', 'competition_name', 'Comp', 'ranking', '1', 'achievement_date', '2026-04-01',
    'cover_image', '00000000-0000-4000-8000-000000000913',
    'certificate_file', '00000000-0000-4000-8000-000000000914'
  ))->>'id')::uuid;
  perform public.update_achievement(ach_id, jsonb_build_object(
    'cover_image', '00000000-0000-4000-8000-000000000915',
    'certificate_file', '00000000-0000-4000-8000-000000000916'
  ));
  select * into strict audit_rec from public.audit_logs
  where action = 'ACHIEVEMENT_UPDATED' and entity_id = ach_id;
  if audit_rec.new_values->'changed_fields' is distinct from '["certificate_file","cover_image"]'::jsonb then
    raise exception 'achievement media replace changed_fields mismatch: %', to_jsonb(audit_rec);
  end if;
  perform set_config('uvics.test_ach_id', ach_id::text, true);
end$$;
reset role;

-- Buktikan pelepasan pada update_competition (911) dan update_achievement (913, 914) SEBELUM record dihapus
do $$
declare
  v_comp_id uuid := current_setting('uvics.test_comp_id')::uuid;
  v_ach_id uuid := current_setting('uvics.test_ach_id')::uuid;
  v_intent uuid;
begin
  foreach v_intent in array array[
    '00000000-0000-4000-8000-000000000911'::uuid,
    '00000000-0000-4000-8000-000000000913'::uuid,
    '00000000-0000-4000-8000-000000000914'::uuid
  ] loop
    if (select reference_type from private.upload_intents where id = v_intent) is not null
       or (select reference_id from private.upload_intents where id = v_intent) is not null then
      raise exception 'update_* replace did not release % before delete', v_intent;
    end if;
  end loop;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000912') is distinct from 'competition'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000912') is distinct from v_comp_id then
    raise exception 'current competition poster 912 is not bound to comp_id';
  end if;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000915') is distinct from 'achievement'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000915') is distinct from v_ach_id
     or (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000916') is distinct from 'achievement_certificate'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000916') is distinct from v_ach_id then
    raise exception 'current achievement media 915/916 are not bound to ach_id';
  end if;
end$$;

-- Kosongkan poster competition (912) dan certificate_file achievement (916), lalu verifikasi lagi sebelum delete_*
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
begin
  perform public.update_competition(current_setting('uvics.test_comp_id')::uuid, jsonb_build_object('poster', null));
  perform public.update_achievement(current_setting('uvics.test_ach_id')::uuid, jsonb_build_object('certificate_file', null));
end$$;
reset role;

do $$
declare
  v_ach_id uuid := current_setting('uvics.test_ach_id')::uuid;
  v_intent uuid;
begin
  foreach v_intent in array array[
    '00000000-0000-4000-8000-000000000912'::uuid,
    '00000000-0000-4000-8000-000000000916'::uuid
  ] loop
    if (select reference_type from private.upload_intents where id = v_intent) is not null
       or (select reference_id from private.upload_intents where id = v_intent) is not null then
      raise exception 'update_* clear did not release % before delete', v_intent;
    end if;
  end loop;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000915') is distinct from 'achievement'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000915') is distinct from v_ach_id then
    raise exception 'achievement cover_image 915 was unexpectedly released when clearing certificate_file';
  end if;
end$$;

-- Pasang ulang 912 & tambah 917 lalu hapus record (uji delete_competition & delete_achievement), plus 7c, 7d, 7e
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  comp_id uuid := current_setting('uvics.test_comp_id')::uuid;
  ach_id uuid := current_setting('uvics.test_ach_id')::uuid;
  comp_other_id uuid;
  comp_pub_id uuid;
  comp_reuse_id uuid;
  ach_pub_id uuid;
  proj_id uuid;
  proj_reuse_id uuid;
begin
  perform public.update_competition(comp_id, jsonb_build_object('poster', '00000000-0000-4000-8000-000000000912'));
  perform public.delete_competition(comp_id);

  perform public.update_achievement(ach_id, jsonb_build_object('certificate_file', '00000000-0000-4000-8000-000000000917'));
  perform public.delete_achievement(ach_id);

  -- Referensi legacy non-UUID pada fixture lama tidak boleh meledak saat dikosongkan
  perform public.update_achievement('00000000-0000-4000-8000-000000000721'::uuid, jsonb_build_object('certificate_file', null));

  -- 7c. Project: siapkan project dengan cover_image 918 untuk uji pelepasan intent berstatus PUBLIC
  proj_id := (public.create_project(jsonb_build_object(
    'title', 'Release Proj', 'slug', 'release-proj', 'summary', 'Ringkasan',
    'cover_image', '00000000-0000-4000-8000-000000000918'
  ))->>'id')::uuid;
  perform set_config('uvics.test_proj_id', proj_id::text, true);

  -- 7d. Intent dilepas (masih HELD) bisa dipakai ulang oleh record lain
  proj_reuse_id := (public.create_project(jsonb_build_object(
    'title', 'Reuse Source Proj', 'slug', 'reuse-source-proj', 'summary', 'Ringkasan',
    'cover_image', '00000000-0000-4000-8000-000000000924'
  ))->>'id')::uuid;
  perform public.update_project(proj_reuse_id, jsonb_build_object('cover_image', null));
  comp_reuse_id := (public.create_competition(jsonb_build_object(
    'title', 'Reuse Target Comp', 'slug', 'reuse-target-comp', 'organizer', 'UVICS',
    'poster', '00000000-0000-4000-8000-000000000924'
  ))->>'id')::uuid;
  if comp_reuse_id is null then
    raise exception 'released HELD intent could not be bound to another record';
  end if;

  -- 7e. Siapkan record untuk uji proteksi record lain (920) dan status PUBLISHING (921, 922)
  comp_other_id := (public.create_competition(jsonb_build_object(
    'title', 'Other Active Comp', 'slug', 'other-active-comp', 'organizer', 'UVICS',
    'poster', '00000000-0000-4000-8000-000000000920'
  ))->>'id')::uuid;
  -- Update judul sambil mengirim ulang poster yang sama tidak boleh melepas 920
  perform public.update_competition(comp_other_id, jsonb_build_object(
    'title', 'Other Active Comp Updated',
    'poster', '00000000-0000-4000-8000-000000000920'
  ));
  comp_pub_id := (public.create_competition(jsonb_build_object(
    'title', 'Publishing Comp', 'slug', 'publishing-comp', 'organizer', 'UVICS',
    'poster', '00000000-0000-4000-8000-000000000921'
  ))->>'id')::uuid;
  ach_pub_id := (public.create_achievement(jsonb_build_object(
    'title', 'Publishing Ach', 'slug', 'publishing-ach', 'competition_name', 'Comp', 'ranking', '1', 'achievement_date', '2026-04-02',
    'cover_image', '00000000-0000-4000-8000-000000000922',
    'certificate_file', '00000000-0000-4000-8000-000000000923'
  ))->>'id')::uuid;
  perform set_config('uvics.test_comp_other_id', comp_other_id::text, true);
  perform set_config('uvics.test_comp_pub_id', comp_pub_id::text, true);
  perform set_config('uvics.test_ach_pub_id', ach_pub_id::text, true);
end$$;
reset role;

-- 7f. Sisipkan record dengan kolom menunjuk UUID intent milik record lain (920): beda reference_id & beda reference_type
do $$
declare
  v_comp_other_id uuid := current_setting('uvics.test_comp_other_id')::uuid;
  v_comp_foreign_id uuid;
begin
  insert into public.competitions (title, slug, organizer, poster)
  values ('Foreign Ref Comp', 'foreign-ref-comp', 'UVICS', '00000000-0000-4000-8000-000000000920')
  returning id into v_comp_foreign_id;
  perform set_config('uvics.test_comp_foreign_id', v_comp_foreign_id::text, true);

  insert into public.projects (id, title, slug, summary, cover_image)
  values (v_comp_other_id, 'Foreign Type Proj', 'foreign-type-proj', 'Ringkasan', '00000000-0000-4000-8000-000000000920');
end$$;

-- Tandai 918 sebagai PUBLIC (selesai dipublikasikan) serta 921 dan 922 sedang PUBLISHING
do $$
declare
  u uuid := '00000000-0000-4000-8000-000000000001';
  s uuid := '00000000-0000-4000-8000-000000000011';
begin
  perform public.begin_media_publication(u, s, '00000000-0000-4000-8000-000000000918'::uuid, 'project', current_setting('uvics.test_proj_id')::uuid);
  perform public.finish_media_publication(u, s, '00000000-0000-4000-8000-000000000918'::uuid, 'pub-asset-918', 1);
  perform public.begin_media_publication(u, s, '00000000-0000-4000-8000-000000000921'::uuid, 'competition', current_setting('uvics.test_comp_pub_id')::uuid);
  perform public.begin_media_publication(u, s, '00000000-0000-4000-8000-000000000922'::uuid, 'achievement', current_setting('uvics.test_ach_pub_id')::uuid);
end$$;

-- Ganti cover_image PUBLIC (918 -> 919) & verifikasi 918 dilepas sebelum project dihapus, lalu uji record lain & PUBLISHING
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
begin
  perform public.update_project(current_setting('uvics.test_proj_id')::uuid, jsonb_build_object('cover_image', '00000000-0000-4000-8000-000000000919'));
end$$;
reset role;

do $$
declare
  v_proj_id uuid := current_setting('uvics.test_proj_id')::uuid;
begin
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000918') is not null
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000918') is not null then
    raise exception 'update_project did not release PUBLIC intent 918 before delete';
  end if;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000919') is distinct from 'project'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000919') is distinct from v_proj_id then
    raise exception 'current project cover_image 919 is not bound to proj_id';
  end if;
end$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
begin
  perform public.delete_project(current_setting('uvics.test_proj_id')::uuid);
  -- Kosongkan & hapus record yang menunjuk intent 920 milik comp_other_id (tidak boleh melepas 920)
  perform public.update_competition(current_setting('uvics.test_comp_foreign_id')::uuid, jsonb_build_object('poster', null));
  perform public.delete_competition(current_setting('uvics.test_comp_foreign_id')::uuid);
  perform public.update_project(current_setting('uvics.test_comp_other_id')::uuid, jsonb_build_object('cover_image', null));
  perform public.delete_project(current_setting('uvics.test_comp_other_id')::uuid);
  perform public.update_competition(current_setting('uvics.test_comp_pub_id')::uuid, jsonb_build_object('poster', null));
  perform public.delete_competition(current_setting('uvics.test_comp_pub_id')::uuid);
  perform public.delete_achievement(current_setting('uvics.test_ach_pub_id')::uuid);
end$$;
reset role;

-- Verifikasi claim_media_cleanup pada semua intent yang dilepas, serta proteksi intent PUBLISHING & milik record lain
do $$
declare
  v_intent uuid;
  v_claimed jsonb;
  v_comp_other_id uuid := current_setting('uvics.test_comp_other_id')::uuid;
  v_comp_pub_id uuid := current_setting('uvics.test_comp_pub_id')::uuid;
  v_ach_pub_id uuid := current_setting('uvics.test_ach_pub_id')::uuid;
begin
  -- Semua intent 911..919 dan 923 (sertifikat non-PUBLISHING di ach_pub) harus dilepas & bisa diklaim cleanup
  foreach v_intent in array array[
    '00000000-0000-4000-8000-000000000911'::uuid,
    '00000000-0000-4000-8000-000000000912'::uuid,
    '00000000-0000-4000-8000-000000000913'::uuid,
    '00000000-0000-4000-8000-000000000914'::uuid,
    '00000000-0000-4000-8000-000000000915'::uuid,
    '00000000-0000-4000-8000-000000000916'::uuid,
    '00000000-0000-4000-8000-000000000917'::uuid,
    '00000000-0000-4000-8000-000000000918'::uuid,
    '00000000-0000-4000-8000-000000000919'::uuid,
    '00000000-0000-4000-8000-000000000923'::uuid
  ] loop
    if (select reference_type from private.upload_intents where id = v_intent) is not null
       or (select reference_id from private.upload_intents where id = v_intent) is not null then
      raise exception 'orphaned intent % was not released', v_intent;
    end if;
    v_claimed := private.claim_media_cleanup(v_intent);
    if v_claimed->>'cleanup_status' is distinct from 'READY' then
      raise exception 'released intent % was not claimable by cleanup: %', v_intent, v_claimed;
    end if;
  end loop;

  -- Intent milik record aktif lain (920) tidak tersentuh dan tetap ditolak cleanup
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000920') is distinct from 'competition'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000920') is distinct from v_comp_other_id then
    raise exception 'intent bound to another active record was modified';
  end if;
  begin
    perform private.claim_media_cleanup('00000000-0000-4000-8000-000000000920'::uuid);
    raise exception 'cleanup claimed intent still bound to active record';
  exception when check_violation then null; end;

  -- Intent PUBLISHING (921, 922) tidak dilepas di tengah publikasi dan tetap ditolak cleanup
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000921') is distinct from 'competition'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000921') is distinct from v_comp_pub_id
     or (select publication_status from private.upload_intents where id = '00000000-0000-4000-8000-000000000921') is distinct from 'PUBLISHING' then
    raise exception 'PUBLISHING competition intent was released or altered';
  end if;
  if (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000922') is distinct from 'achievement'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000922') is distinct from v_ach_pub_id
     or (select publication_status from private.upload_intents where id = '00000000-0000-4000-8000-000000000922') is distinct from 'PUBLISHING' then
    raise exception 'PUBLISHING achievement intent was released or altered';
  end if;
  begin
    perform private.claim_media_cleanup('00000000-0000-4000-8000-000000000921'::uuid);
    raise exception 'cleanup claimed PUBLISHING competition intent';
  exception when check_violation then null; end;
  begin
    perform private.claim_media_cleanup('00000000-0000-4000-8000-000000000922'::uuid);
    raise exception 'cleanup claimed PUBLISHING achievement intent';
  exception when check_violation then null; end;
end$$;

-- 8. Atomisitas: Kegagalan audit membatalkan mutasi konten dan pelepasan intent media
create function public.fail_content_audit_fixture() returns trigger language plpgsql as $$
begin
  raise exception 'content audit fixture failure';
end$$;
create trigger fail_content_audit_fixture before insert on public.audit_logs for each row execute function public.fail_content_audit_fixture();

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  v_comp_other_id uuid := current_setting('uvics.test_comp_other_id')::uuid;
begin
  begin
    perform public.create_competition(jsonb_build_object(
      'title', 'Rollback Comp',
      'slug', 'rollback-comp',
      'organizer', 'Org'
    ));
    raise exception 'create_competition without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'content audit fixture failure' then raise; end if;
  end;

  begin
    perform public.update_competition(v_comp_other_id, jsonb_build_object('poster', null));
    raise exception 'update_competition media release without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'content audit fixture failure' then raise; end if;
  end;

  begin
    perform public.delete_competition(v_comp_other_id);
    raise exception 'delete_competition media release without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'content audit fixture failure' then raise; end if;
  end;

  begin
    perform public.archive_competition('00000000-0000-4000-8000-000000000711'::uuid);
    raise exception 'archive_competition without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'content audit fixture failure' then raise; end if;
  end;
  begin
    perform public.archive_achievement('00000000-0000-4000-8000-000000000721'::uuid);
    raise exception 'archive_achievement without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'content audit fixture failure' then raise; end if;
  end;
  begin
    perform public.archive_project('00000000-0000-4000-8000-000000000731'::uuid);
    raise exception 'archive_project without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'content audit fixture failure' then raise; end if;
  end;
end$$;
reset role;
drop trigger fail_content_audit_fixture on public.audit_logs;
drop function public.fail_content_audit_fixture();

do $$
declare
  v_comp_other_id uuid := current_setting('uvics.test_comp_other_id')::uuid;
begin
  if exists (select from public.competitions where slug = 'rollback-comp')
     or (select publication_status from public.competitions where id = '00000000-0000-4000-8000-000000000711') is distinct from 'PUBLISHED'
     or (select publication_status from public.achievements where id = '00000000-0000-4000-8000-000000000721') is distinct from 'PUBLISHED'
     or (select publication_status from public.projects where id = '00000000-0000-4000-8000-000000000731') is distinct from 'PUBLISHED' then
    raise exception 'competition/archive mutation was not rolled back upon audit failure';
  end if;
  if (select poster from public.competitions where id = v_comp_other_id) is distinct from '00000000-0000-4000-8000-000000000920'
     or (select reference_type from private.upload_intents where id = '00000000-0000-4000-8000-000000000920') is distinct from 'competition'
     or (select reference_id from private.upload_intents where id = '00000000-0000-4000-8000-000000000920') is distinct from v_comp_other_id then
    raise exception 'media release was not rolled back atomically upon audit failure';
  end if;
end$$;

-- 9. Issue #89: Archive ter-audit (competitions, achievements, projects), visibilitas anon/non-admin, dan terbit ulang
insert into auth.sessions (id, user_id, created_at) values
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000001', statement_timestamp() - interval '2 hours');

-- Sesi admin kedaluwarsa ditolak 42501 termasuk di jalur idempoten
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000012'::uuid)::text, true);
set local role authenticated;
do $$
begin
  begin
    perform public.archive_competition('00000000-0000-4000-8000-000000000713'::uuid);
    raise exception 'expired session executed archive_competition';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_achievement('00000000-0000-4000-8000-000000000723'::uuid);
    raise exception 'expired session executed archive_achievement';
  exception when insufficient_privilege then null; end;
  begin
    perform public.archive_project('00000000-0000-4000-8000-000000000733'::uuid);
    raise exception 'expired session executed archive_project';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- Admin aktif mengarsipkan konten PUBLISHED & DRAFT, memverifikasi audit, trigger updated_at, idempotensi, dan P0002
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  v_res jsonb;
  v_audit public.audit_logs;
begin
  -- Archive PUBLISHED -> ARCHIVED (ketiga entitas)
  v_res := public.archive_competition('00000000-0000-4000-8000-000000000711'::uuid);
  if v_res->>'publication_status' is distinct from 'ARCHIVED'
     or (v_res->>'updated_at')::timestamptz <= '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'archive_competition failed on PUBLISHED row: %', v_res;
  end if;
  select * into strict v_audit from public.audit_logs
  where action = 'COMPETITION_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000711';
  if v_audit.old_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb then
    raise exception 'COMPETITION_ARCHIVED audit mismatch: %', to_jsonb(v_audit);
  end if;

  v_res := public.archive_achievement('00000000-0000-4000-8000-000000000721'::uuid);
  if v_res->>'publication_status' is distinct from 'ARCHIVED'
     or (v_res->>'updated_at')::timestamptz <= '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'archive_achievement failed on PUBLISHED row: %', v_res;
  end if;
  select * into strict v_audit from public.audit_logs
  where action = 'ACHIEVEMENT_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000721';
  if v_audit.old_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb then
    raise exception 'ACHIEVEMENT_ARCHIVED audit mismatch: %', to_jsonb(v_audit);
  end if;

  v_res := public.archive_project('00000000-0000-4000-8000-000000000731'::uuid);
  if v_res->>'publication_status' is distinct from 'ARCHIVED'
     or (v_res->>'updated_at')::timestamptz <= '2020-01-01T00:00:00Z'::timestamptz then
    raise exception 'archive_project failed on PUBLISHED row: %', v_res;
  end if;
  select * into strict v_audit from public.audit_logs
  where action = 'PROJECT_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000731';
  if v_audit.old_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb then
    raise exception 'PROJECT_ARCHIVED audit mismatch: %', to_jsonb(v_audit);
  end if;

  -- Archive DRAFT -> ARCHIVED (audit old_values DRAFT)
  perform public.archive_competition('00000000-0000-4000-8000-000000000712'::uuid);
  select * into strict v_audit from public.audit_logs
  where action = 'COMPETITION_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000712';
  if v_audit.old_values is distinct from '{"publication_status":"DRAFT"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb then
    raise exception 'DRAFT COMPETITION_ARCHIVED audit mismatch: %', to_jsonb(v_audit);
  end if;

  perform public.archive_achievement('00000000-0000-4000-8000-000000000722'::uuid);
  select * into strict v_audit from public.audit_logs
  where action = 'ACHIEVEMENT_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000722';
  if v_audit.old_values is distinct from '{"publication_status":"DRAFT"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb then
    raise exception 'DRAFT ACHIEVEMENT_ARCHIVED audit mismatch: %', to_jsonb(v_audit);
  end if;

  perform public.archive_project('00000000-0000-4000-8000-000000000732'::uuid);
  select * into strict v_audit from public.audit_logs
  where action = 'PROJECT_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000732';
  if v_audit.old_values is distinct from '{"publication_status":"DRAFT"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb then
    raise exception 'DRAFT PROJECT_ARCHIVED audit mismatch: %', to_jsonb(v_audit);
  end if;

  -- Idempoten saat sudah ARCHIVED (713, 723, 733): updated_at tetap 2020-01-01 dan tidak menulis audit baru
  v_res := public.archive_competition('00000000-0000-4000-8000-000000000713'::uuid);
  if v_res->>'publication_status' is distinct from 'ARCHIVED'
     or (select updated_at from public.competitions where id = '00000000-0000-4000-8000-000000000713') is distinct from '2020-01-01T00:00:00Z'::timestamptz
     or exists (select from public.audit_logs where action = 'COMPETITION_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000713') then
    raise exception 'archive_competition not idempotent on ARCHIVED row';
  end if;

  v_res := public.archive_achievement('00000000-0000-4000-8000-000000000723'::uuid);
  if v_res->>'publication_status' is distinct from 'ARCHIVED'
     or (select updated_at from public.achievements where id = '00000000-0000-4000-8000-000000000723') is distinct from '2020-01-01T00:00:00Z'::timestamptz
     or exists (select from public.audit_logs where action = 'ACHIEVEMENT_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000723') then
    raise exception 'archive_achievement not idempotent on ARCHIVED row';
  end if;

  v_res := public.archive_project('00000000-0000-4000-8000-000000000733'::uuid);
  if v_res->>'publication_status' is distinct from 'ARCHIVED'
     or (select updated_at from public.projects where id = '00000000-0000-4000-8000-000000000733') is distinct from '2020-01-01T00:00:00Z'::timestamptz
     or exists (select from public.audit_logs where action = 'PROJECT_ARCHIVED' and entity_id = '00000000-0000-4000-8000-000000000733') then
    raise exception 'archive_project not idempotent on ARCHIVED row';
  end if;

  -- Missing ID -> P0002 (no_data_found)
  begin
    perform public.archive_competition(gen_random_uuid());
    raise exception 'missing competition archive reported success';
  exception when no_data_found then null; end;
  begin
    perform public.archive_achievement(gen_random_uuid());
    raise exception 'missing achievement archive reported success';
  exception when no_data_found then null; end;
  begin
    perform public.archive_project(gen_random_uuid());
    raise exception 'missing project archive reported success';
  exception when no_data_found then null; end;

  -- Admin aktif tetap dapat membaca konten yang baru diarsipkan
  if (select publication_status from public.competitions where id = '00000000-0000-4000-8000-000000000711') is distinct from 'ARCHIVED'
     or (select publication_status from public.achievements where id = '00000000-0000-4000-8000-000000000721') is distinct from 'ARCHIVED'
     or (select publication_status from public.projects where id = '00000000-0000-4000-8000-000000000731') is distinct from 'ARCHIVED' then
    raise exception 'active admin cannot see archived content';
  end if;
end$$;
reset role;

-- Konten ARCHIVED tidak terbaca oleh anon maupun authenticated non-admin
set local role anon;
do $$
begin
  if exists (select from public.competitions)
     or exists (select from public.achievements)
     or exists (select from public.projects)
     or exists (select from public.achievement_members)
     or exists (select from public.project_members) then
    raise exception 'anon leaked archived content or child rows';
  end if;
end$$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002"}', true);
set local role authenticated;
do $$
begin
  if exists (select from public.competitions)
     or exists (select from public.achievements)
     or exists (select from public.projects)
     or exists (select from public.achievement_members)
     or exists (select from public.project_members) then
    raise exception 'authenticated non-admin leaked archived content or child rows';
  end if;
end$$;
reset role;

-- Konten ARCHIVED boleh diterbitkan ulang via publish_* (seperti pages & programs) dan kembali terbaca anon
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  v_audit public.audit_logs;
begin
  perform public.publish_competition('00000000-0000-4000-8000-000000000711'::uuid);
  select * into strict v_audit from public.audit_logs
  where action = 'COMPETITION_PUBLISHED' and entity_id = '00000000-0000-4000-8000-000000000711';
  if v_audit.old_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb then
    raise exception 're-publish competition audit mismatch: %', to_jsonb(v_audit);
  end if;

  perform public.publish_achievement('00000000-0000-4000-8000-000000000721'::uuid);
  select * into strict v_audit from public.audit_logs
  where action = 'ACHIEVEMENT_PUBLISHED' and entity_id = '00000000-0000-4000-8000-000000000721';
  if v_audit.old_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb then
    raise exception 're-publish achievement audit mismatch: %', to_jsonb(v_audit);
  end if;

  perform public.publish_project('00000000-0000-4000-8000-000000000731'::uuid);
  select * into strict v_audit from public.audit_logs
  where action = 'PROJECT_PUBLISHED' and entity_id = '00000000-0000-4000-8000-000000000731';
  if v_audit.old_values is distinct from '{"publication_status":"ARCHIVED"}'::jsonb
     or v_audit.new_values is distinct from '{"publication_status":"PUBLISHED"}'::jsonb then
    raise exception 're-publish project audit mismatch: %', to_jsonb(v_audit);
  end if;
end$$;
reset role;

set local role anon;
do $$
begin
  if (select count(*) from public.competitions) <> 1
     or (select count(*) from public.achievements) <> 1
     or (select count(*) from public.projects) <> 1 then
    raise exception 're-published content not visible to anon';
  end if;
end$$;
reset role;

-- 10. Issue #115 (D40): achievements.project_id (FK on delete set null + index), featured, category, projects.category, proyeksi publik & RLS 3 peran
do $$
begin
  -- Pastikan index FK achievements_project_id_idx ada dan kolom featured default false
  if not exists (
    select 1
    from pg_index i
    join pg_class idx on idx.oid = i.indexrelid
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = 'public.achievements'::regclass
      and idx.relname = 'achievements_project_id_idx'
      and a.attname = 'project_id'
  ) then
    raise exception 'achievements_project_id_idx missing on achievements.project_id';
  end if;

  -- Check constraint category pada achievements & projects (maks 120 karakter, tidak kosong/spasi)
  begin
    insert into public.achievements (title, slug, competition_name, ranking, achievement_date, category)
    values ('Bad Cat', 'bad-cat-ach-blank', 'C', '1', '2026-06-01', '   ');
    raise exception 'blank achievement category accepted';
  exception when check_violation then null; end;
  begin
    insert into public.achievements (title, slug, competition_name, ranking, achievement_date, category)
    values ('Bad Cat', 'bad-cat-ach-len', 'C', '1', '2026-06-01', repeat('a', 121));
    raise exception 'achievement category > 120 accepted';
  exception when check_violation then null; end;
  begin
    insert into public.projects (title, slug, summary, category)
    values ('Bad Cat', 'bad-cat-proj-blank', 'S', '   ');
    raise exception 'blank project category accepted';
  exception when check_violation then null; end;
  begin
    insert into public.projects (title, slug, summary, category)
    values ('Bad Cat', 'bad-cat-proj-len', 'S', repeat('a', 121));
    raise exception 'project category > 120 accepted';
  exception when check_violation then null; end;

  -- Nilai batas 120 karakter & default featured = false diterima
  insert into public.achievements (title, slug, competition_name, ranking, achievement_date, category)
  values ('Max Cat Ach', 'max-cat-ach', 'C', '1', '2026-06-01', repeat('a', 120));
  if (select featured from public.achievements where slug = 'max-cat-ach') is distinct from false then
    raise exception 'achievements.featured default must be false';
  end if;

  -- Grant kolom eksplisit: project_id mentah tertutup untuk anon & authenticated; helper privat tertutup
  if has_column_privilege('anon', 'public.achievements', 'project_id', 'SELECT')
     or has_column_privilege('authenticated', 'public.achievements', 'project_id', 'SELECT') then
    raise exception 'achievements.project_id direct select must be revoked from anon and authenticated';
  end if;
  if not has_column_privilege('anon', 'public.achievements', 'featured', 'SELECT')
     or not has_column_privilege('anon', 'public.achievements', 'category', 'SELECT')
     or not has_column_privilege('anon', 'public.projects', 'category', 'SELECT') then
    raise exception 'anon missing explicit column grants for D40 fields';
  end if;
  if has_function_privilege('service_role', 'public.read_public_achievement_projects()', 'EXECUTE')
     or has_function_privilege('anon', 'private.achievement_project_id(jsonb)', 'EXECUTE')
     or has_function_privilege('authenticated', 'private.achievement_project_id(jsonb)', 'EXECUTE')
     or has_function_privilege('service_role', 'private.achievement_project_id(jsonb)', 'EXECUTE') then
    raise exception 'D40 helper/reader execute privileges mismatch';
  end if;
end$$;

-- Admin aktif: validasi input RPC, audit create/update, get_admin_*, tautan project DRAFT/ARCHIVED/PUBLISHED, & on delete set null
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  v_proj_pub uuid := '00000000-0000-4000-8000-000000000731';
  v_proj_draft uuid := '00000000-0000-4000-8000-000000000732';
  v_proj_arch uuid := '00000000-0000-4000-8000-000000000733';
  v_proj_cat jsonb;
  v_proj_del uuid;
  v_ach_pub_linked jsonb;
  v_ach_pub_linked_id uuid;
  v_ach_draft_linked_id uuid;
  v_ach_arch_linked_id uuid;
  v_ach_del_linked_id uuid;
  v_admin_ach jsonb;
  v_admin_proj jsonb;
  v_audit public.audit_logs;
begin
  -- Input tidak valid pada create_achievement / update_achievement / create_project
  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Bad Proj', 'slug', 'bad-proj-uuid', 'competition_name', 'C', 'ranking', '1', 'achievement_date', '2026-06-02',
      'project_id', 'not-a-uuid'
    ));
    raise exception 'invalid project_id accepted';
  exception when check_violation then null; end;
  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Missing Proj', 'slug', 'missing-proj-fk', 'competition_name', 'C', 'ranking', '1', 'achievement_date', '2026-06-02',
      'project_id', gen_random_uuid()
    ));
    raise exception 'non-existent project_id accepted';
  exception when foreign_key_violation then null; end;
  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Bad Feat', 'slug', 'bad-feat-ach', 'competition_name', 'C', 'ranking', '1', 'achievement_date', '2026-06-02',
      'featured', 'true'
    ));
    raise exception 'non-boolean featured accepted on create_achievement';
  exception when check_violation then null; end;
  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Bad Cat Type', 'slug', 'bad-cat-type-ach', 'competition_name', 'C', 'ranking', '1', 'achievement_date', '2026-06-02',
      'category', 123
    ));
    raise exception 'non-string category accepted on create_achievement';
  exception when check_violation then null; end;
  begin
    perform public.create_project(jsonb_build_object(
      'title', 'Bad Cat Type', 'slug', 'bad-cat-type-proj', 'summary', 'S',
      'category', jsonb_build_array('Web')
    ));
    raise exception 'non-string category accepted on create_project';
  exception when check_violation then null; end;

  -- create_project dengan category -> audit changed_fields & get_admin_project
  v_proj_cat := public.create_project(jsonb_build_object(
    'title', 'Cat Project', 'slug', 'cat-project', 'summary', 'Ringkasan',
    'category', 'Web App'
  ));
  v_proj_del := (v_proj_cat->>'id')::uuid;
  if v_proj_cat->>'category' is distinct from 'Web App' then
    raise exception 'create_project did not store category: %', v_proj_cat;
  end if;
  select * into strict v_audit from public.audit_logs where action = 'PROJECT_CREATED' and entity_id = v_proj_del;
  if v_audit.new_values->'changed_fields' is distinct from '["category"]'::jsonb then
    raise exception 'PROJECT_CREATED category changed_fields mismatch: %', to_jsonb(v_audit);
  end if;
  v_admin_proj := public.get_admin_project(v_proj_del);
  if v_admin_proj->>'category' is distinct from 'Web App' then
    raise exception 'get_admin_project missing category: %', v_admin_proj;
  end if;
  perform public.update_project(v_proj_del, jsonb_build_object('category', 'Mobile App'));
  select * into strict v_audit from public.audit_logs where action = 'PROJECT_UPDATED' and entity_id = v_proj_del;
  if v_audit.new_values->'changed_fields' is distinct from '["category"]'::jsonb then
    raise exception 'PROJECT_UPDATED category changed_fields mismatch: %', to_jsonb(v_audit);
  end if;
  -- Mengirim ulang category yang sama tidak menulis audit tambahan
  perform public.update_project(v_proj_del, jsonb_build_object('category', 'Mobile App'));
  if (select count(*) from public.audit_logs where action = 'PROJECT_UPDATED' and entity_id = v_proj_del) <> 1 then
    raise exception 'no-op project category update wrote duplicate audit';
  end if;

  -- create_achievement dengan project_id, featured, category -> audit & get_admin_achievement
  v_ach_pub_linked := public.create_achievement(jsonb_build_object(
    'title', 'Linked Pub Ach', 'slug', 'linked-pub-ach', 'competition_name', 'Hack', 'ranking', '1', 'achievement_date', '2026-06-10',
    'project_id', v_proj_pub,
    'featured', true,
    'category', 'Hackathon'
  ));
  v_ach_pub_linked_id := (v_ach_pub_linked->>'id')::uuid;
  if v_ach_pub_linked->>'project_id' is distinct from v_proj_pub::text
     or (v_ach_pub_linked->>'featured')::boolean is not true
     or v_ach_pub_linked->>'category' is distinct from 'Hackathon' then
    raise exception 'create_achievement D40 fields mismatch: %', v_ach_pub_linked;
  end if;
  select * into strict v_audit from public.audit_logs where action = 'ACHIEVEMENT_CREATED' and entity_id = v_ach_pub_linked_id;
  if v_audit.new_values->'changed_fields' is distinct from '["category","featured","project_id"]'::jsonb then
    raise exception 'ACHIEVEMENT_CREATED D40 changed_fields mismatch: %', to_jsonb(v_audit);
  end if;

  -- update_achievement menolak featured null / non-boolean dan project_id invalid
  begin
    perform public.update_achievement(v_ach_pub_linked_id, '{"featured": null}'::jsonb);
    raise exception 'null featured accepted on update_achievement';
  exception when check_violation then null; end;
  begin
    perform public.update_achievement(v_ach_pub_linked_id, '{"project_id": 42}'::jsonb);
    raise exception 'numeric project_id accepted on update_achievement';
  exception when check_violation then null; end;

  -- Achievement PUBLISHED tertaut ke project DRAFT (732) dan project ARCHIVED (733)
  v_ach_draft_linked_id := (public.create_achievement(jsonb_build_object(
    'title', 'Linked Draft Proj Ach', 'slug', 'linked-draft-proj-ach', 'competition_name', 'Hack', 'ranking', '2', 'achievement_date', '2026-06-11',
    'project_id', v_proj_draft,
    'category', 'UI/UX'
  ))->>'id')::uuid;
  v_ach_arch_linked_id := (public.create_achievement(jsonb_build_object(
    'title', 'Linked Arch Proj Ach', 'slug', 'linked-arch-proj-ach', 'competition_name', 'Hack', 'ranking', '3', 'achievement_date', '2026-06-12',
    'project_id', v_proj_arch
  ))->>'id')::uuid;
  -- Achievement DRAFT tertaut ke project yang akan dihapus
  v_ach_del_linked_id := (public.create_achievement(jsonb_build_object(
    'title', 'Linked Del Proj Ach', 'slug', 'linked-del-proj-ach', 'competition_name', 'Hack', 'ranking', '4', 'achievement_date', '2026-06-13',
    'project_id', v_proj_del
  ))->>'id')::uuid;

  perform public.publish_achievement(v_ach_pub_linked_id);
  perform public.publish_achievement(v_ach_draft_linked_id);
  perform public.publish_achievement(v_ach_arch_linked_id);

  -- get_admin_achievement tetap melihat project_id walaupun project berstatus DRAFT
  v_admin_ach := public.get_admin_achievement(v_ach_draft_linked_id);
  if v_admin_ach->>'project_id' is distinct from v_proj_draft::text
     or v_admin_ach->>'category' is distinct from 'UI/UX'
     or (v_admin_ach->>'featured')::boolean is not false then
    raise exception 'get_admin_achievement D40 fields mismatch: %', v_admin_ach;
  end if;

  -- Hapus project tertaut: achievements.project_id otomatis menjadi NULL (on delete set null)
  perform public.delete_project(v_proj_del);
  v_admin_ach := public.get_admin_achievement(v_ach_del_linked_id);
  if v_admin_ach->>'project_id' is not null then
    raise exception 'delete_project did not set achievements.project_id to null: %', v_admin_ach;
  end if;

  -- Update achievement mengubah category, featured, dan project_id (audit urut abjad)
  perform public.update_achievement(v_ach_del_linked_id, jsonb_build_object(
    'project_id', v_proj_pub,
    'featured', true,
    'category', 'AI'
  ));
  select * into strict v_audit from public.audit_logs where action = 'ACHIEVEMENT_UPDATED' and entity_id = v_ach_del_linked_id;
  if v_audit.new_values->'changed_fields' is distinct from '["category","featured","project_id"]'::jsonb then
    raise exception 'ACHIEVEMENT_UPDATED D40 changed_fields mismatch: %', to_jsonb(v_audit);
  end if;
  -- Lepas project_id & kosongkan category
  perform public.update_achievement(v_ach_del_linked_id, '{"project_id": null, "category": null}'::jsonb);
  v_admin_ach := public.get_admin_achievement(v_ach_del_linked_id);
  if v_admin_ach->>'project_id' is not null or v_admin_ach->>'category' is not null then
    raise exception 'update_achievement did not clear project_id/category: %', v_admin_ach;
  end if;
  -- Tautkan kembali ke project PUBLISHED dan biarkan DRAFT: proyeksi publik di bawah tidak boleh memuatnya
  perform public.update_achievement(v_ach_del_linked_id, jsonb_build_object('project_id', v_proj_pub));
  v_admin_ach := public.get_admin_achievement(v_ach_del_linked_id);
  if v_admin_ach->>'project_id' is distinct from v_proj_pub::text
     or v_admin_ach->>'publication_status' is distinct from 'DRAFT' then
    raise exception 'fixture must be a DRAFT achievement linked to a PUBLISHED project: %', v_admin_ach;
  end if;

  perform set_config('uvics.d40_ach_pub_linked', v_ach_pub_linked_id::text, true);
  perform set_config('uvics.d40_ach_draft_linked', v_ach_draft_linked_id::text, true);
  perform set_config('uvics.d40_ach_arch_linked', v_ach_arch_linked_id::text, true);
  perform set_config('uvics.d40_ach_del_linked', v_ach_del_linked_id::text, true);
end$$;
reset role;

-- Proyeksi publik & penolakan project_id mentah pada anon & authenticated non-admin
set local role anon;
do $$
declare
  v_map jsonb;
  v_pub text := current_setting('uvics.d40_ach_pub_linked');
  v_draft text := current_setting('uvics.d40_ach_draft_linked');
  v_arch text := current_setting('uvics.d40_ach_arch_linked');
  v_unpublished text := current_setting('uvics.d40_ach_del_linked');
begin
  begin
    perform project_id from public.achievements;
    raise exception 'anon read raw achievements.project_id';
  exception when insufficient_privilege then null; end;

  if not exists (select from public.achievements where id = v_pub::uuid and featured = true and category = 'Hackathon') then
    raise exception 'anon cannot read featured/category on published achievement';
  end if;
  perform category from public.projects;

  v_map := public.read_public_achievement_projects();
  if v_map->v_pub is distinct from jsonb_build_object('id', '00000000-0000-4000-8000-000000000731'::uuid, 'slug', 'published-proj', 'title', 'Published Proj')
     or v_map ? v_draft
     or v_map ? v_arch then
    raise exception 'anon read_public_achievement_projects leaked non-PUBLISHED project or missed PUBLISHED: %', v_map;
  end if;
  if v_map ? v_unpublished then
    raise exception 'anon read_public_achievement_projects leaked DRAFT achievement: %', v_map;
  end if;
end$$;
reset role;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002"}', true);
set local role authenticated;
do $$
declare
  v_map jsonb;
  v_pub text := current_setting('uvics.d40_ach_pub_linked');
  v_draft text := current_setting('uvics.d40_ach_draft_linked');
  v_arch text := current_setting('uvics.d40_ach_arch_linked');
  v_unpublished text := current_setting('uvics.d40_ach_del_linked');
begin
  begin
    perform project_id from public.achievements;
    raise exception 'non-admin authenticated read raw achievements.project_id';
  exception when insufficient_privilege then null; end;

  v_map := public.read_public_achievement_projects();
  if v_map->v_pub is null or v_map ? v_draft or v_map ? v_arch then
    raise exception 'non-admin read_public_achievement_projects mismatch: %', v_map;
  end if;
  if v_map ? v_unpublished then
    raise exception 'non-admin read_public_achievement_projects leaked DRAFT achievement: %', v_map;
  end if;
end$$;
reset role;

-- Saat project DRAFT (732) diterbitkan, relasinya muncul; saat diarsipkan kembali, relasinya hilang dari proyeksi publik
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
select public.publish_project('00000000-0000-4000-8000-000000000732'::uuid);
reset role;

set local role anon;
do $$
begin
  if not (public.read_public_achievement_projects() ? current_setting('uvics.d40_ach_draft_linked')) then
    raise exception 'published project relation did not appear in read_public_achievement_projects';
  end if;
end$$;
reset role;

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
select public.archive_project('00000000-0000-4000-8000-000000000732'::uuid);
reset role;

set local role anon;
do $$
begin
  if public.read_public_achievement_projects() ? current_setting('uvics.d40_ach_draft_linked') then
    raise exception 'archived project relation stayed visible in read_public_achievement_projects';
  end if;
end$$;
reset role;

-- Atomisitas D40: kegagalan audit membatalkan perubahan project_id, featured, dan category
create function public.fail_d40_audit_fixture() returns trigger language plpgsql as $$
begin
  raise exception 'd40 audit fixture failure';
end$$;
create trigger fail_d40_audit_fixture before insert on public.audit_logs for each row execute function public.fail_d40_audit_fixture();

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
begin
  begin
    perform public.update_achievement(
      current_setting('uvics.d40_ach_pub_linked')::uuid,
      '{"project_id": null, "featured": false, "category": "Rollback"}'::jsonb
    );
    raise exception 'D40 update_achievement without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'd40 audit fixture failure' then raise; end if;
  end;
  begin
    perform public.update_project('00000000-0000-4000-8000-000000000731'::uuid, '{"category": "Rollback"}'::jsonb);
    raise exception 'D40 update_project without audit succeeded';
  exception when raise_exception then
    if sqlerrm <> 'd40 audit fixture failure' then raise; end if;
  end;
end$$;
reset role;
drop trigger fail_d40_audit_fixture on public.audit_logs;
drop function public.fail_d40_audit_fixture();

do $$
begin
  if (select project_id from public.achievements where id = current_setting('uvics.d40_ach_pub_linked')::uuid) is distinct from '00000000-0000-4000-8000-000000000731'::uuid
     or (select featured from public.achievements where id = current_setting('uvics.d40_ach_pub_linked')::uuid) is not true
     or (select category from public.achievements where id = current_setting('uvics.d40_ach_pub_linked')::uuid) is distinct from 'Hackathon'
     or (select category from public.projects where id = '00000000-0000-4000-8000-000000000731'::uuid) is not null then
    raise exception 'D40 changes were not rolled back atomically upon audit failure';
  end if;
end$$;

-- =====================================================================
-- Issue #88: Block publishing content with private/non-PUBLIC media
-- =====================================================================
insert into private.upload_intents (
  id, owner_id, category, kind, public_id, preset, max_bytes,
  issued_at, expires_at, cleanup_not_before, status, cleanup_status,
  asset_id, version, format, bytes, width, height
) values
  ('00000000-0000-4000-8000-000000008801', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000008801', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-8801', 1, 'png', 1024, 100, 100),
  ('00000000-0000-4000-8000-000000008802', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000008802', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-8802', 1, 'png', 1024, 100, 100),
  ('00000000-0000-4000-8000-000000008803', '00000000-0000-4000-8000-000000000001', 'poster', 'image', 'uvics/pending/00000000-0000-4000-8000-000000008803', 'uvics_image_5mb_v1', 5242880, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-8803', 1, 'png', 1024, 100, 100),
  ('00000000-0000-4000-8000-000000008804', '00000000-0000-4000-8000-000000000001', 'certificate', 'pdf', 'uvics/pending/00000000-0000-4000-8000-000000008804', 'uvics_pdf_10mb_v1', 10485760, statement_timestamp(), statement_timestamp() + interval '1 hour', statement_timestamp() + interval '65 minutes', 'COMPLETED', 'HELD', 'asset-8804', 1, 'pdf', 2048, 0, 0);

-- Helper privat assert_media_is_public tidak boleh bisa dijalankan anon/authenticated/service_role
do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(r, 'private.assert_media_is_public(text,text,uuid)', 'execute') then
      raise exception '% should not execute private.assert_media_is_public', r;
    end if;
  end loop;
end$$;

select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  v_comp_id uuid;
  v_ach_id uuid;
  v_proj_id uuid;
  v_hint text;
begin
  v_comp_id := (public.create_competition(jsonb_build_object(
    'title', 'Gate Lomba #88', 'slug', 'gate-lomba-88', 'organizer', 'UVICS',
    'poster', '00000000-0000-4000-8000-000000008801'
  ))->>'id')::uuid;
  v_ach_id := (public.create_achievement(jsonb_build_object(
    'title', 'Gate Prestasi #88', 'slug', 'gate-prestasi-88', 'competition_name', 'Hack',
    'ranking', 'Juara 1', 'achievement_date', '2026-12-01',
    'cover_image', '00000000-0000-4000-8000-000000008802',
    'certificate_file', '00000000-0000-4000-8000-000000008804'
  ))->>'id')::uuid;
  v_proj_id := (public.create_project(jsonb_build_object(
    'title', 'Gate Project #88', 'slug', 'gate-project-88', 'summary', 'Ringkasan',
    'cover_image', '00000000-0000-4000-8000-000000008803'
  ))->>'id')::uuid;

  perform set_config('uvics.g88_comp', v_comp_id::text, true);
  perform set_config('uvics.g88_ach', v_ach_id::text, true);
  perform set_config('uvics.g88_proj', v_proj_id::text, true);

  -- Harus ditolak 22023 + hint media_not_public selama intent masih PRIVATE
  begin
    perform public.publish_competition(v_comp_id);
    raise exception 'publish_competition should reject private poster';
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from 'media_not_public' then raise exception 'wrong hint: %', v_hint; end if;
  end;

  begin
    perform public.publish_achievement(v_ach_id);
    raise exception 'publish_achievement should reject private cover_image';
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from 'media_not_public' then raise exception 'wrong hint: %', v_hint; end if;
  end;

  begin
    perform public.publish_project(v_proj_id);
    raise exception 'publish_project should reject private cover_image';
  exception when invalid_parameter_value then
    get stacked diagnostics v_hint = pg_exception_hint;
    if v_hint is distinct from 'media_not_public' then raise exception 'wrong hint: %', v_hint; end if;
  end;
end$$;
reset role;

-- Tandai ketiga intent media publik menjadi PUBLIC (certificate 8804 tetap PRIVATE!)
update private.upload_intents
set publication_status = 'PUBLIC',
    published_public_id = 'uvics/published/' || id::text,
    published_asset_id = 'pub-' || id::text,
    published_version = 1
where id in (
  '00000000-0000-4000-8000-000000008801',
  '00000000-0000-4000-8000-000000008802',
  '00000000-0000-4000-8000-000000008803'
);

-- Setelah media publik menjadi PUBLIC, admin aktif dapat menerbitkan ketiga konten
-- (certificate_file tetap PRIVATE dan tidak menghalangi publish_achievement)
set local role authenticated;
select public.publish_competition(current_setting('uvics.g88_comp')::uuid);
select public.publish_achievement(current_setting('uvics.g88_ach')::uuid);
select public.publish_project(current_setting('uvics.g88_proj')::uuid);
reset role;

do $$
begin
  if (select publication_status from public.competitions where id = current_setting('uvics.g88_comp')::uuid) <> 'PUBLISHED'
     or (select publication_status from public.achievements where id = current_setting('uvics.g88_ach')::uuid) <> 'PUBLISHED'
     or (select publication_status from public.projects where id = current_setting('uvics.g88_proj')::uuid) <> 'PUBLISHED'
     or (select publication_status from private.upload_intents where id = '00000000-0000-4000-8000-000000008804') <> 'PRIVATE' then
    raise exception '#88 publish after PUBLIC media failed';
  end if;
end$$;

-- anon tidak boleh membaca draft dan tidak bisa memanggil publish_*
set local role anon;
select set_config('request.jwt.claims', '{}', true);
do $$
begin
  begin
    perform public.publish_competition(current_setting('uvics.g88_comp')::uuid);
    raise exception 'anon should not execute publish_competition';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.publish_achievement(current_setting('uvics.g88_ach')::uuid);
    raise exception 'anon should not execute publish_achievement';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.publish_project(current_setting('uvics.g88_proj')::uuid);
    raise exception 'anon should not execute publish_project';
  exception when insufficient_privilege then null;
  end;
end$$;
reset role;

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
  '00000000-0000-4000-8000-000000008805',
  '00000000-0000-4000-8000-000000008806',
  '00000000-0000-4000-8000-000000008807',
  '00000000-0000-4000-8000-000000008808'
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

select pg_temp.g88_published_gate('competition', 'competitions', 'poster', current_setting('uvics.g88_comp')::uuid, '00000000-0000-4000-8000-000000008806', '00000000-0000-4000-8000-000000008805');
select pg_temp.g88_published_gate('achievement', 'achievements', 'cover_image', current_setting('uvics.g88_ach')::uuid, '00000000-0000-4000-8000-000000008807', '00000000-0000-4000-8000-000000008805');
select pg_temp.g88_published_gate('project', 'projects', 'cover_image', current_setting('uvics.g88_proj')::uuid, '00000000-0000-4000-8000-000000008808', '00000000-0000-4000-8000-000000008805');

-- Jalur di luar RPC (SQL operator atau seed) ikut diperiksa, dan fungsi trigger tidak bisa dipanggil langsung.
do $$
declare
  r text;
begin
  perform pg_temp.g88_expect_rejected(
    'insert into public.competitions (title, slug, organizer, publication_status, poster) values (''Langsung'', ''gate-langsung-88'', ''Org'', ''PUBLISHED'', $1::text)',
    '00000000-0000-4000-8000-000000008805'
  );
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if has_function_privilege(r, 'private.require_public_media()', 'execute') then
      raise exception '% should not execute private.require_public_media', r;
    end if;
  end loop;
end$$;

rollback;
