-- #48 (D25): pengunjung membaca data organisasi hanya lewat reader berproyeksi field;
-- tabel organisasi dan membership tetap tertutup untuk anon.
begin;

insert into auth.users (id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
insert into public.admins (id, name, is_active) values ('00000000-0000-4000-8000-000000000001', 'Synthetic Admin', true);
insert into auth.sessions (id, user_id, created_at) values ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', statement_timestamp());

insert into public.departments (id, name, slug, description, display_order, active) values
  ('00000000-0000-4000-8000-000000048001', 'Web Development', 'web-development', 'Mengelola website UVICS', 2, true),
  ('00000000-0000-4000-8000-000000048002', 'Public Relations', 'public-relations', null, 1, true),
  ('00000000-0000-4000-8000-000000048003', 'Departemen Lama', 'departemen-lama', 'Sudah dibubarkan', 0, false);

insert into public.positions (id, name, description, level, display_order, active) values
  ('00000000-0000-4000-8000-000000048011', 'President', 'Ketua umum', 'CORE', 1, true),
  ('00000000-0000-4000-8000-000000048012', 'Coordinator', null, 'COORDINATOR', 2, true),
  ('00000000-0000-4000-8000-000000048013', 'Member', null, 'MEMBER', 3, true),
  ('00000000-0000-4000-8000-000000048014', 'Posisi Lama', null, 'MEMBER', 0, false);

insert into public.organization_periods (id, name, start_date, end_date, status) values
  ('00000000-0000-4000-8000-000000048021', '2026/2027', '2026-08-01', '2027-07-31', 'ACTIVE'),
  ('00000000-0000-4000-8000-000000048022', '2025/2026', '2025-08-01', '2026-07-31', 'ENDED'),
  ('00000000-0000-4000-8000-000000048023', '2027/2028', '2027-08-01', '2028-07-31', 'UPCOMING');

-- Kontak dan identitas akademik diisi agar kebocoran field ikut tertangkap perbandingan persis.
insert into public.members (id, full_name, nim, email, phone, batch, bio, public_profile, deleted_at) values
  ('00000000-0000-4000-8000-000000048031', 'Andi Publik', '10502180001', 'andi@student.unklab.ac.id', '+6281200000001', 2023, 'Bio privat', true, null),
  ('00000000-0000-4000-8000-000000048032', 'Budi Publik', '10502180002', 'budi@student.unklab.ac.id', '+6281200000002', 2023, null, true, null),
  ('00000000-0000-4000-8000-000000048033', 'Citra Privat', '10502180003', 'citra@student.unklab.ac.id', null, 2024, null, false, null),
  ('00000000-0000-4000-8000-000000048034', 'Dewi Terhapus', '10502180004', 'dewi@student.unklab.ac.id', null, 2024, null, true, statement_timestamp()),
  ('00000000-0000-4000-8000-000000048035', 'Eka Mendatang', '10502180005', 'eka@student.unklab.ac.id', null, 2025, null, true, null),
  ('00000000-0000-4000-8000-000000048036', 'Fajar Lama', '10502180006', 'fajar@student.unklab.ac.id', null, 2022, null, true, null),
  ('00000000-0000-4000-8000-000000048037', 'Gita Berakhir', '10502180007', 'gita@student.unklab.ac.id', null, 2023, null, true, null),
  ('00000000-0000-4000-8000-000000048038', 'Hana Hari Ini', '10502180008', 'hana@student.unklab.ac.id', null, 2023, null, true, null),
  ('00000000-0000-4000-8000-000000048039', 'Indra Masa Depan', '10502180009', 'indra@student.unklab.ac.id', null, 2023, null, true, null),
  ('00000000-0000-4000-8000-000000048040', 'Joko Purna', '10502180010', 'joko@student.unklab.ac.id', null, 2022, null, true, null);

insert into public.membership_histories (member_id, organization_period_id, department_id, position_id) values
  -- Periode ACTIVE: pengurus inti tanpa departemen (D24), koordinator, opt-out, dan soft delete.
  ('00000000-0000-4000-8000-000000048031', '00000000-0000-4000-8000-000000048021', null, '00000000-0000-4000-8000-000000048011'),
  ('00000000-0000-4000-8000-000000048032', '00000000-0000-4000-8000-000000048021', '00000000-0000-4000-8000-000000048001', '00000000-0000-4000-8000-000000048012'),
  ('00000000-0000-4000-8000-000000048033', '00000000-0000-4000-8000-000000048021', '00000000-0000-4000-8000-000000048001', '00000000-0000-4000-8000-000000048013'),
  ('00000000-0000-4000-8000-000000048034', '00000000-0000-4000-8000-000000048021', '00000000-0000-4000-8000-000000048001', '00000000-0000-4000-8000-000000048013'),
  -- Periode ENDED tetap memakai nama departemen/posisi yang kini nonaktif.
  ('00000000-0000-4000-8000-000000048032', '00000000-0000-4000-8000-000000048022', '00000000-0000-4000-8000-000000048002', '00000000-0000-4000-8000-000000048013'),
  ('00000000-0000-4000-8000-000000048036', '00000000-0000-4000-8000-000000048022', '00000000-0000-4000-8000-000000048003', '00000000-0000-4000-8000-000000048014'),
  -- Periode UPCOMING belum boleh terlihat.
  ('00000000-0000-4000-8000-000000048035', '00000000-0000-4000-8000-000000048023', '00000000-0000-4000-8000-000000048001', '00000000-0000-4000-8000-000000048013');

-- Penempatan yang diakhiri: tanggal relatif ke hari ini WITA agar tes tidak bergantung tanggal jalan.
insert into public.membership_histories (member_id, organization_period_id, department_id, position_id, start_date, end_date)
select v.member_id::uuid, v.period_id::uuid, '00000000-0000-4000-8000-000000048001', '00000000-0000-4000-8000-000000048013',
  today - 30, today + v.end_offset
from (select (statement_timestamp() at time zone 'Asia/Makassar')::date as today) as t,
  (values
    -- Periode ACTIVE: berakhir kemarin disembunyikan, berakhir hari ini atau nanti tetap tampil.
    ('00000000-0000-4000-8000-000000048037', '00000000-0000-4000-8000-000000048021', -1),
    ('00000000-0000-4000-8000-000000048038', '00000000-0000-4000-8000-000000048021', 0),
    ('00000000-0000-4000-8000-000000048039', '00000000-0000-4000-8000-000000048021', 30),
    -- Periode ENDED: penempatan yang sudah berakhir tetap tampil sebagai histori.
    ('00000000-0000-4000-8000-000000048040', '00000000-0000-4000-8000-000000048022', -1)
  ) as v(member_id, period_id, end_offset);

create function pg_temp.check_public_organization() returns void language plpgsql as $$
begin
  if public.read_public_organization() is distinct from '{
    "departments": [
      {"id": "00000000-0000-4000-8000-000000048002", "slug": "public-relations", "name": "Public Relations", "description": null},
      {"id": "00000000-0000-4000-8000-000000048001", "slug": "web-development", "name": "Web Development", "description": "Mengelola website UVICS"}
    ],
    "positions": [
      {"id": "00000000-0000-4000-8000-000000048011", "name": "President", "level": "CORE"},
      {"id": "00000000-0000-4000-8000-000000048012", "name": "Coordinator", "level": "COORDINATOR"},
      {"id": "00000000-0000-4000-8000-000000048013", "name": "Member", "level": "MEMBER"}
    ],
    "periods": [
      {"id": "00000000-0000-4000-8000-000000048021", "name": "2026/2027", "start_date": "2026-08-01", "end_date": "2027-07-31", "status": "ACTIVE"},
      {"id": "00000000-0000-4000-8000-000000048022", "name": "2025/2026", "start_date": "2025-08-01", "end_date": "2026-07-31", "status": "ENDED"}
    ]
  }'::jsonb then
    raise exception 'proyeksi organisasi publik salah untuk %: %', current_user, public.read_public_organization();
  end if;

  -- Hanya public_profile = true dan belum soft delete; field mengikuti input toPublicMember (D02).
  if public.read_public_organization_structure('00000000-0000-4000-8000-000000048021') is distinct from '[
    {"full_name": "Andi Publik", "position_name": "President", "position_level": "CORE", "department_name": null},
    {"full_name": "Budi Publik", "position_name": "Coordinator", "position_level": "COORDINATOR", "department_name": "Web Development"},
    {"full_name": "Hana Hari Ini", "position_name": "Member", "position_level": "MEMBER", "department_name": "Web Development"},
    {"full_name": "Indra Masa Depan", "position_name": "Member", "position_level": "MEMBER", "department_name": "Web Development"}
  ]'::jsonb then
    raise exception 'struktur periode ACTIVE salah untuk %: %', current_user,
      public.read_public_organization_structure('00000000-0000-4000-8000-000000048021');
  end if;
  if public.read_public_organization_structure('00000000-0000-4000-8000-000000048022') is distinct from '[
    {"full_name": "Fajar Lama", "position_name": "Posisi Lama", "position_level": "MEMBER", "department_name": "Departemen Lama"},
    {"full_name": "Budi Publik", "position_name": "Member", "position_level": "MEMBER", "department_name": "Public Relations"},
    {"full_name": "Joko Purna", "position_name": "Member", "position_level": "MEMBER", "department_name": "Web Development"}
  ]'::jsonb then
    raise exception 'struktur periode ENDED salah untuk %: %', current_user,
      public.read_public_organization_structure('00000000-0000-4000-8000-000000048022');
  end if;
  if public.read_public_organization_structure('00000000-0000-4000-8000-000000048023') <> '[]'::jsonb
    or public.read_public_organization_structure('00000000-0000-4000-8000-000000048099') <> '[]'::jsonb
    or public.read_public_organization_structure(null) <> '[]'::jsonb then
    raise exception 'periode UPCOMING, tidak dikenal, atau null harus kosong untuk %', current_user;
  end if;
end;
$$;

-- anon: reader terbuka, tabel tertutup.
set local role anon;
select pg_temp.check_public_organization();
do $$
declare
  t text;
begin
  foreach t in array array['departments', 'positions', 'organization_periods', 'members', 'membership_histories'] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'tabel % terbuka untuk anon', t;
    exception when insufficient_privilege then null;
    end;
  end loop;
end$$;
reset role;

-- authenticated non-admin: reader sama, tabel 0 baris.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002"}', true);
set local role authenticated;
select pg_temp.check_public_organization();
do $$begin
  if exists (select from public.departments) or exists (select from public.positions)
    or exists (select from public.organization_periods) or exists (select from public.members)
    or exists (select from public.membership_histories) then
    raise exception 'tabel organisasi terbuka untuk non-admin';
  end if;
end$$;
reset role;

-- Admin aktif: reader tetap berproyeksi walau admin bisa membaca tabel mentah.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000011"}', true);
set local role authenticated;
select pg_temp.check_public_organization();
do $$begin
  if (select count(*) from public.departments) <> 3 or (select count(*) from public.membership_histories) <> 11 then
    raise exception 'admin aktif harus tetap membaca tabel mentah';
  end if;
end$$;
reset role;

do $$
declare
  f text;
begin
  foreach f in array array['public.read_public_organization()', 'public.read_public_organization_structure(uuid)'] loop
    if not has_function_privilege('anon', f, 'EXECUTE')
      or not has_function_privilege('authenticated', f, 'EXECUTE')
      or has_function_privilege('service_role', f, 'EXECUTE') then
      raise exception 'grant reader % salah', f;
    end if;
  end loop;
end$$;

rollback;
