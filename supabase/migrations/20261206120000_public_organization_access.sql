-- Akses publik data organisasi (D25, issue #48).
-- Tabel departments, positions, organization_periods, members, dan membership_histories tetap
-- tanpa grant anon. Pengunjung hanya membaca proyeksi field lewat dua reader di bawah.

-- Departemen aktif, posisi aktif, dan periode ACTIVE/ENDED. Periode UPCOMING belum diumumkan.
create function public.read_public_organization()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'departments', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', d.id, 'slug', d.slug, 'name', d.name, 'description', d.description)
        order by d.display_order, d.name, d.id
      )
      from public.departments as d
      where d.active
    ), '[]'::jsonb),
    'positions', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', p.id, 'name', p.name, 'level', p.level)
        order by p.display_order, p.name, p.id
      )
      from public.positions as p
      where p.active
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', o.id, 'name', o.name, 'start_date', o.start_date, 'end_date', o.end_date, 'status', o.status)
        order by o.start_date desc, o.id
      )
      from public.organization_periods as o
      where o.status in ('ACTIVE', 'ENDED')
    ), '[]'::jsonb)
  );
$$;

-- Struktur pengurus satu periode ACTIVE/ENDED dengan proyeksi member D02 (input toPublicMember).
-- Hanya member public_profile = true yang belum soft delete. public_profile tetap bukan bukti
-- persetujuan (D02, D31). Foto belum dikirim sampai bentuk referensi media member ditetapkan.
-- Nama departemen/posisi yang kini nonaktif tetap tampil karena periode lampau adalah histori.
create function public.read_public_organization_structure(p_period_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'full_name', m.full_name,
      'position_name', p.name,
      'position_level', p.level,
      'department_name', d.name
    )
    order by p.display_order, d.display_order nulls first, m.full_name, h.id
  ), '[]'::jsonb)
  from public.membership_histories as h
  join public.organization_periods as o on o.id = h.organization_period_id
  join public.members as m on m.id = h.member_id
  join public.positions as p on p.id = h.position_id
  left join public.departments as d on d.id = h.department_id
  where h.organization_period_id = p_period_id
    and o.status in ('ACTIVE', 'ENDED')
    and m.public_profile
    and m.deleted_at is null
    -- Periode ACTIVE menampilkan pengurus saat ini (tanggal WITA); periode ENDED tetap histori lengkap.
    and (o.status = 'ENDED'
      or h.end_date is null
      or h.end_date >= (statement_timestamp() at time zone 'Asia/Makassar')::date);
$$;

revoke all on function public.read_public_organization(), public.read_public_organization_structure(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.read_public_organization(), public.read_public_organization_structure(uuid)
  to anon, authenticated;
