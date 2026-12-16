-- #110: Petakan fieldErrors lewat hint yang stabil pada error RPC.

create or replace function public.admin_convert_registration_to_member(
  p_registration_id uuid,
  p_organization_period_id uuid,
  p_position_id uuid,
  p_start_date date,
  p_department_id uuid default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  reg public.registrations;
  period public.organization_periods;
  pos public.positions;
  is_active boolean;
  new_member_id uuid;
  new_history_id uuid;
begin
  -- Cek sesi admin aktif
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  -- Kunci baris pendaftar (mencegah double conversion konkuren)
  select * into reg from public.registrations
    where id = p_registration_id for update;
  if not found then
    raise no_data_found;
  end if;

  -- Hanya ACCEPTED yang boleh dikonversi (D12)
  if reg.status <> 'ACCEPTED' then
    raise exception 'Hanya pendaftar berstatus ACCEPTED yang dapat dikonversi';
  end if;

  -- Cegah konversi ganda (D12)
  if reg.converted_member_id is not null then
    raise exception 'Pendaftar sudah pernah dikonversi';
  end if;

  -- Periode belum berakhir dan tanggal mulai di dalam rentangnya (PRD §65)
  select * into period from public.organization_periods where id = p_organization_period_id;
  if not found then
    raise exception 'Periode organisasi tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if period.status = 'ENDED' then
    raise exception 'Periode organisasi sudah berakhir';
  end if;
  if p_start_date is null or p_start_date not between period.start_date and period.end_date then
    raise exception 'Tanggal mulai harus berada dalam periode organisasi';
  end if;

  -- Posisi harus ada dan aktif
  select * into pos from public.positions where id = p_position_id;
  if not found then
    raise exception 'Posisi tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if not pos.active then
    raise exception 'Posisi tidak aktif';
  end if;

  -- D24 + D29: posisi selain CORE dan ADVISOR wajib memiliki departemen.
  if pos.level not in ('CORE', 'ADVISOR') and p_department_id is null then
    raise exception 'Posisi level % wajib memiliki departemen', pos.level
      using errcode = 'check_violation', hint = 'position_department_required';
  end if;

  if p_department_id is not null then
    select active into is_active from public.departments where id = p_department_id;
    if not found then
      raise exception 'Departemen tidak ditemukan' using errcode = 'no_data_found';
    end if;
    if not is_active then
      raise exception 'Departemen tidak aktif';
    end if;
  end if;

  -- members.nim dan members.email unik (D09); tolak dengan alasan jelas, bukan unique_violation.
  if exists (select 1 from public.members m where m.nim = reg.nim or m.email = reg.email) then
    raise exception 'NIM atau email sudah terdaftar sebagai member';
  end if;

  -- Buat member baru berstatus ACTIVE (PRD §9 lifecycle); public_profile mengikuti default tabel (false, D31).
  insert into public.members (
    full_name, nim, email, phone, faculty, study_program,
    batch, photo, status, joined_at
  ) values (
    reg.full_name, reg.nim, reg.email, reg.phone,
    reg.faculty, reg.study_program, reg.batch, reg.photo,
    'ACTIVE', p_start_date::timestamptz
  ) returning id into new_member_id;

  -- Buat membership history (D14: tidak pernah dihapus)
  insert into public.membership_histories (
    member_id, organization_period_id, department_id, position_id, start_date
  ) values (
    new_member_id, p_organization_period_id,
    p_department_id, p_position_id, p_start_date
  ) returning id into new_history_id;

  -- Hubungkan registrasi ke member baru
  update public.registrations
    set converted_member_id = new_member_id
    where id = reg.id;

  -- Audit persisten atomik (D13)
  perform private.write_audit(
    auth.uid(),
    'APPLICANT_CONVERTED',
    'registration',
    reg.id,
    '{}'::jsonb,
    jsonb_build_object(
      'member_id', new_member_id,
      'organization_period_id', p_organization_period_id,
      'department_id', p_department_id,
      'position_id', p_position_id
    )
  );

  return jsonb_build_object(
    'member_id', new_member_id,
    'membership_history_id', new_history_id,
    'registration_id', reg.id
  );
end;
$$;

create or replace function public.admin_create_organization_period(p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.organization_periods;
  v_name text;
  v_start_date date;
  v_end_date date;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  perform private.require_json_object(p_values);
  v_name := private.parse_json_text(p_values, 'name', true, 120);
  v_start_date := private.parse_json_date(p_values, 'start_date', true);
  v_end_date := private.parse_json_date(p_values, 'end_date', true);

  if v_end_date < v_start_date then
    raise exception 'end_date harus setelah atau sama dengan start_date'
      using errcode = 'check_violation', hint = 'end_date_before_start_date';
  end if;

  -- Periode baru selalu berstatus UPCOMING; aktivasi/pengakhiran lewat RPC khusus.
  insert into public.organization_periods (name, start_date, end_date, status)
  values (v_name, v_start_date, v_end_date, 'UPCOMING')
  returning * into r;

  perform private.write_audit(
    auth.uid(),
    'ORGANIZATION_PERIOD_CREATED',
    'organization_period',
    r.id,
    '{}'::jsonb,
    jsonb_build_object(
      'name', r.name,
      'start_date', r.start_date,
      'end_date', r.end_date,
      'status', r.status
    )
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.admin_update_organization_period(p_id uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.organization_periods;
  r public.organization_periods;
  v_changed text[];
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.organization_periods
    where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  perform private.require_json_object(p_changes);

  r := previous;
  if p_changes ? 'name' then
    r.name := private.parse_json_text(p_changes, 'name', true, 120);
  end if;
  if p_changes ? 'start_date' then
    r.start_date := private.parse_json_date(p_changes, 'start_date', true);
  end if;
  if p_changes ? 'end_date' then
    r.end_date := private.parse_json_date(p_changes, 'end_date', true);
  end if;

  if r.end_date < r.start_date then
    raise exception 'end_date harus setelah atau sama dengan start_date'
      using errcode = 'check_violation', hint = 'end_date_before_start_date';
  end if;

  if r.start_date is distinct from previous.start_date
    or r.end_date is distinct from previous.end_date then
    if exists (
      select 1 from public.membership_histories mh
      where mh.organization_period_id = p_id
        and (
          (mh.start_date is not null and (mh.start_date < r.start_date or mh.start_date > r.end_date))
          or (mh.end_date is not null and (mh.end_date < r.start_date or mh.end_date > r.end_date))
        )
    ) then
      raise exception 'Rentang tanggal periode harus mencakup seluruh histori keanggotaan yang ada';
    end if;
  end if;

  v_changed := array_remove(array[
    case when r.end_date is distinct from previous.end_date then 'end_date' end,
    case when r.name is distinct from previous.name then 'name' end,
    case when r.start_date is distinct from previous.start_date then 'start_date' end
  ], null);
  if cardinality(v_changed) = 0 then
    return to_jsonb(previous);
  end if;

  update public.organization_periods
  set name = r.name, start_date = r.start_date, end_date = r.end_date
  where id = p_id
  returning * into r;

  perform private.write_audit(
    auth.uid(),
    'ORGANIZATION_PERIOD_UPDATED',
    'organization_period',
    r.id,
    jsonb_build_object(
      'name', previous.name,
      'start_date', previous.start_date,
      'end_date', previous.end_date
    ),
    jsonb_build_object(
      'name', r.name,
      'start_date', r.start_date,
      'end_date', r.end_date,
      'changed_fields', to_jsonb(v_changed)
    )
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.admin_assign_membership_history(p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_member_id uuid;
  v_period_id uuid;
  v_department_id uuid;
  v_position_id uuid;
  v_start_date date;
  v_end_date date;
  v_notes text;
  v_member public.members;
  v_period public.organization_periods;
  v_pos public.positions;
  v_dept public.departments;
  r public.membership_histories;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  perform private.require_json_object(p_values);
  v_member_id := private.parse_json_uuid(p_values, 'member_id', true);
  v_period_id := private.parse_json_uuid(p_values, 'organization_period_id', true);
  v_department_id := private.parse_json_uuid(p_values, 'department_id', false);
  v_position_id := private.parse_json_uuid(p_values, 'position_id', true);
  v_start_date := private.parse_json_date(p_values, 'start_date', true);
  v_end_date := private.parse_json_date(p_values, 'end_date', false);
  v_notes := private.parse_json_text(p_values, 'notes', false, 2000);

  if v_end_date is not null and v_end_date < v_start_date then
    raise exception 'end_date harus setelah atau sama dengan start_date'
      using errcode = 'check_violation', hint = 'end_date_before_start_date';
  end if;

  -- Kunci referensi (for share) agar konsisten terhadap delete/update konkuren termasuk kolom non-key.
  select * into v_member from public.members
    where id = v_member_id for share;
  if not found or v_member.deleted_at is not null then
    raise exception 'Member tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if v_member.status <> 'ACTIVE' then
    raise exception 'Hanya member aktif yang dapat ditempatkan pada periode organisasi';
  end if;

  select * into v_period from public.organization_periods
    where id = v_period_id for share;
  if not found then
    raise exception 'Periode organisasi tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if v_period.status = 'ENDED' then
    raise exception 'Periode organisasi sudah berakhir';
  end if;
  if v_start_date not between v_period.start_date and v_period.end_date then
    raise exception 'Tanggal mulai harus berada dalam periode organisasi';
  end if;
  if v_end_date is not null and v_end_date not between v_period.start_date and v_period.end_date then
    raise exception 'Tanggal selesai harus berada dalam periode organisasi';
  end if;

  select * into v_pos from public.positions
    where id = v_position_id for share;
  if not found then
    raise exception 'Posisi tidak ditemukan' using errcode = 'no_data_found';
  end if;
  if not v_pos.active then
    raise exception 'Posisi tidak aktif';
  end if;

  -- D24 + D29: posisi selain CORE dan ADVISOR wajib memiliki departemen.
  if v_pos.level not in ('CORE', 'ADVISOR') and v_department_id is null then
    raise exception 'Posisi level % wajib memiliki departemen', v_pos.level
      using errcode = 'check_violation', hint = 'position_department_required';
  end if;

  if v_department_id is not null then
    select * into v_dept from public.departments
      where id = v_department_id for share;
    if not found then
      raise exception 'Departemen tidak ditemukan' using errcode = 'no_data_found';
    end if;
    if not v_dept.active then
      raise exception 'Departemen tidak aktif';
    end if;
  end if;

  insert into public.membership_histories (
    member_id,
    organization_period_id,
    department_id,
    position_id,
    start_date,
    end_date,
    notes
  ) values (
    v_member_id,
    v_period_id,
    v_department_id,
    v_position_id,
    v_start_date,
    v_end_date,
    v_notes
  ) returning * into r;

  perform private.write_audit(
    auth.uid(),
    'MEMBERSHIP_HISTORY_CREATED',
    'membership_history',
    r.id,
    '{}'::jsonb,
    jsonb_build_object(
      'member_id', r.member_id,
      'organization_period_id', r.organization_period_id,
      'department_id', r.department_id,
      'position_id', r.position_id,
      'start_date', r.start_date,
      'end_date', r.end_date
    )
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.admin_end_membership_history(
  p_id uuid,
  p_end_date date,
  p_notes text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.membership_histories;
  v_period public.organization_periods;
  v_trimmed_notes text;
  v_new_notes text;
  r public.membership_histories;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.membership_histories
    where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if p_end_date is null then
    raise exception 'Field end_date wajib diisi' using errcode = 'check_violation';
  end if;

  if p_notes is not null then
    v_trimmed_notes := regexp_replace(p_notes, '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if char_length(v_trimmed_notes) > 2000 then
      raise exception 'Catatan penempatan maksimal 2000 karakter' using errcode = 'check_violation';
    end if;
  end if;

  select * into v_period from public.organization_periods
    where id = previous.organization_period_id for share;

  -- null mempertahankan catatan lama, string kosong/spasi menghapusnya
  v_new_notes := case
    when p_notes is null then previous.notes
    else nullif(v_trimmed_notes, '')
  end;

  if previous.end_date is not null then
    if p_end_date = previous.end_date and v_new_notes is not distinct from previous.notes then
      return to_jsonb(previous);
    end if;
    raise exception 'Penempatan keanggotaan sudah diakhiri';
  end if;

  if previous.start_date is not null and p_end_date < previous.start_date then
    raise exception 'end_date harus setelah atau sama dengan start_date'
      using errcode = 'check_violation', hint = 'end_date_before_start_date';
  end if;

  if p_end_date < v_period.start_date or p_end_date > v_period.end_date then
    raise exception 'Tanggal selesai harus berada dalam periode organisasi';
  end if;

  update public.membership_histories
  set end_date = p_end_date, notes = v_new_notes
  where id = p_id
  returning * into r;

  perform private.write_audit(
    auth.uid(),
    'MEMBERSHIP_HISTORY_ENDED',
    'membership_history',
    r.id,
    jsonb_build_object('end_date', previous.end_date),
    jsonb_build_object(
      'end_date', r.end_date,
      'notes_changed', v_new_notes is distinct from previous.notes
    )
  );

  return to_jsonb(r);
end;
$$;
