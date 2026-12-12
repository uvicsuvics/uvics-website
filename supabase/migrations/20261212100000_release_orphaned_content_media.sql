-- Issue #86 ([S3-BE-08]): Release Orphaned Content Media Intents.
-- Melepaskan ikatan upload_intents saat referensi media diganti/dikosongkan (update_*)
-- atau saat record konten dihapus (delete_*) dalam transaksi yang sama dengan mutasi & audit.
-- Intent dengan publication_status = 'PUBLISHING' atau milik record lain tidak tersentuh.

create index upload_intent_reference on private.upload_intents (reference_type, reference_id)
  where reference_id is not null;

create function private.release_content_media(
  p_ref text,
  p_reference_type text,
  p_reference_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_ref is null or btrim(p_ref) = '' then
    return;
  end if;

  begin
    v_id := p_ref::uuid;
  exception when invalid_text_representation then
    return;
  end;

  update private.upload_intents
  set reference_type = null,
      reference_id = null
  where id = v_id
    and reference_type = p_reference_type
    and reference_id = p_reference_id
    and publication_status <> 'PUBLISHING';
end;
$$;
revoke all on function private.release_content_media(text, text, uuid) from public, anon, authenticated, service_role;

create function private.release_content_media_for_record(
  p_reference_types text[],
  p_reference_id uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update private.upload_intents
  set reference_type = null,
      reference_id = null
  where id in (
    select id
    from private.upload_intents
    where reference_type = any(p_reference_types)
      and reference_id = p_reference_id
      and publication_status <> 'PUBLISHING'
    order by id
    for update
  );
end;
$$;
revoke all on function private.release_content_media_for_record(text[], uuid) from public, anon, authenticated, service_role;

create or replace function public.update_competition(p_id uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.competitions;
  r public.competitions;
  v_changed text[];
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.competitions where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise check_violation using message = 'Patch lomba harus berupa objek JSON';
  end if;

  r := previous;
  r.title := coalesce(p_changes->>'title', previous.title);
  r.slug := coalesce(p_changes->>'slug', previous.slug);
  r.organizer := coalesce(p_changes->>'organizer', previous.organizer);
  if p_changes ? 'description' then r.description := coalesce(p_changes->>'description', ''); end if;
  if p_changes ? 'category' then r.category := p_changes->>'category'; end if;
  if p_changes ? 'level' then r.level := (p_changes->>'level')::public.content_level; end if;
  if p_changes ? 'registration_deadline' then r.registration_deadline := (p_changes->>'registration_deadline')::date; end if;
  if p_changes ? 'competition_date' then r.competition_date := (p_changes->>'competition_date')::date; end if;
  if p_changes ? 'registration_url' then r.registration_url := p_changes->>'registration_url'; end if;
  if p_changes ? 'guidebook_url' then r.guidebook_url := p_changes->>'guidebook_url'; end if;
  if p_changes ? 'poster' then
    r.poster := private.validate_content_media(
      p_changes->>'poster',
      'image',
      array['poster', 'thumbnail', 'gallery'],
      'competition',
      p_id
    );
  end if;
  if p_changes ? 'team_size' then r.team_size := p_changes->>'team_size'; end if;
  if p_changes ? 'eligibility' then r.eligibility := p_changes->>'eligibility'; end if;
  if p_changes ? 'status' then r.status := (p_changes->>'status')::public.competition_status; end if;
  if p_changes ? 'featured' then r.featured := (p_changes->>'featured')::boolean; end if;

  v_changed := array_remove(array[
    case when r.category is distinct from previous.category then 'category' end,
    case when r.competition_date is distinct from previous.competition_date then 'competition_date' end,
    case when r.description is distinct from previous.description then 'description' end,
    case when r.eligibility is distinct from previous.eligibility then 'eligibility' end,
    case when r.featured is distinct from previous.featured then 'featured' end,
    case when r.guidebook_url is distinct from previous.guidebook_url then 'guidebook_url' end,
    case when r.level is distinct from previous.level then 'level' end,
    case when r.organizer is distinct from previous.organizer then 'organizer' end,
    case when r.poster is distinct from previous.poster then 'poster' end,
    case when r.registration_deadline is distinct from previous.registration_deadline then 'registration_deadline' end,
    case when r.registration_url is distinct from previous.registration_url then 'registration_url' end,
    case when r.slug is distinct from previous.slug then 'slug' end,
    case when r.status is distinct from previous.status then 'status' end,
    case when r.team_size is distinct from previous.team_size then 'team_size' end,
    case when r.title is distinct from previous.title then 'title' end
  ], null);
  if cardinality(v_changed) = 0 then
    return to_jsonb(previous);
  end if;

  update public.competitions
  set
    title = r.title,
    slug = r.slug,
    organizer = r.organizer,
    description = r.description,
    category = r.category,
    level = r.level,
    registration_deadline = r.registration_deadline,
    competition_date = r.competition_date,
    registration_url = r.registration_url,
    guidebook_url = r.guidebook_url,
    poster = r.poster,
    team_size = r.team_size,
    eligibility = r.eligibility,
    status = r.status,
    featured = r.featured
  where id = p_id
  returning * into r;

  if r.poster is distinct from previous.poster then
    perform private.release_content_media(previous.poster, 'competition', p_id);
  end if;

  perform private.write_audit(
    auth.uid(),
    'COMPETITION_UPDATED',
    'competition',
    p_id,
    jsonb_build_object(
      'title', previous.title,
      'slug', previous.slug,
      'registration_url', previous.registration_url,
      'guidebook_url', previous.guidebook_url
    ),
    jsonb_build_object(
      'title', r.title,
      'slug', r.slug,
      'registration_url', r.registration_url,
      'guidebook_url', r.guidebook_url,
      'changed_fields', to_jsonb(v_changed)
    )
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.delete_competition(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  previous public.competitions;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.competitions where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  delete from public.competitions where id = p_id;
  perform private.release_content_media_for_record(array['competition'], p_id);

  perform private.write_audit(
    auth.uid(),
    'COMPETITION_DELETED',
    'competition',
    p_id,
    jsonb_build_object('title', previous.title, 'slug', previous.slug),
    '{}'::jsonb
  );
end;
$$;

create or replace function public.update_achievement(p_id uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.achievements;
  r public.achievements;
  v_prev_cert text;
  v_new_cert text;
  v_prev_members jsonb;
  v_new_members jsonb;
  v_members_changed boolean := false;
  v_member jsonb;
  v_m_id uuid;
  v_m_name text;
  v_m_role text;
  v_changed text[];
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.achievements where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise check_violation using message = 'Patch prestasi harus berupa objek JSON';
  end if;

  select certificate_file into v_prev_cert from public.achievement_certificates where achievement_id = p_id;
  v_new_cert := v_prev_cert;

  r := previous;
  r.title := coalesce(p_changes->>'title', previous.title);
  r.slug := coalesce(p_changes->>'slug', previous.slug);
  r.competition_name := coalesce(p_changes->>'competition_name', previous.competition_name);
  if p_changes ? 'organizer' then r.organizer := p_changes->>'organizer'; end if;
  if p_changes ? 'level' then r.level := (p_changes->>'level')::public.content_level; end if;
  r.ranking := coalesce(p_changes->>'ranking', previous.ranking);
  if p_changes ? 'achievement_date' then r.achievement_date := (p_changes->>'achievement_date')::date; end if;
  if p_changes ? 'description' then r.description := coalesce(p_changes->>'description', ''); end if;
  if p_changes ? 'cover_image' then
    r.cover_image := private.validate_content_media(
      p_changes->>'cover_image',
      'image',
      array['poster', 'thumbnail', 'gallery'],
      'achievement',
      p_id
    );
  end if;

  if p_changes ? 'certificate_file' then
    if p_changes->>'certificate_file' is null or btrim(p_changes->>'certificate_file') = '' then
      v_new_cert := null;
    else
      v_new_cert := private.validate_content_media(
        p_changes->>'certificate_file',
        null,
        array['certificate'],
        'achievement_certificate',
        p_id
      );
    end if;
  end if;

  if p_changes ? 'members' and p_changes->'members' <> 'null'::jsonb then
    if jsonb_typeof(p_changes->'members') <> 'array' then
      raise check_violation using message = 'Daftar member harus berupa array JSON';
    end if;
    for v_member in select * from jsonb_array_elements(p_changes->'members') loop
      if jsonb_typeof(v_member) <> 'object' then
        raise check_violation using message = 'Baris member harus berupa objek JSON';
      end if;
      v_m_id := (v_member->>'member_id')::uuid;
      v_m_name := v_member->>'member_name';
      if v_m_id is null and (v_m_name is null or btrim(v_m_name) = '') then
        raise exception 'Member row must have either member_id or member_name' using errcode = '22023';
      end if;
    end loop;

    select coalesce(jsonb_agg(
      jsonb_build_object('member_id', am.member_id, 'member_name', am.member_name, 'role', am.role)
      order by am.member_id nulls last, am.member_name nulls last, am.role nulls last
    ), '[]'::jsonb)
    into v_prev_members
    from public.achievement_members am
    where am.achievement_id = p_id;

    select coalesce(jsonb_agg(
      jsonb_build_object(
        'member_id', (elem->>'member_id')::uuid,
        'member_name', elem->>'member_name',
        'role', elem->>'role'
      )
      order by (elem->>'member_id')::uuid nulls last, (elem->>'member_name') nulls last, (elem->>'role') nulls last
    ), '[]'::jsonb)
    into v_new_members
    from jsonb_array_elements(p_changes->'members') as elem;

    v_members_changed := v_new_members is distinct from v_prev_members;
  end if;

  -- Jangan masukkan nama/PII member ke payload audit; hanya nama kolom yang berubah.
  v_changed := array_remove(array[
    case when r.achievement_date is distinct from previous.achievement_date then 'achievement_date' end,
    case when v_new_cert is distinct from v_prev_cert then 'certificate_file' end,
    case when r.competition_name is distinct from previous.competition_name then 'competition_name' end,
    case when r.cover_image is distinct from previous.cover_image then 'cover_image' end,
    case when r.description is distinct from previous.description then 'description' end,
    case when r.level is distinct from previous.level then 'level' end,
    case when v_members_changed then 'members' end,
    case when r.organizer is distinct from previous.organizer then 'organizer' end,
    case when r.ranking is distinct from previous.ranking then 'ranking' end,
    case when r.slug is distinct from previous.slug then 'slug' end,
    case when r.title is distinct from previous.title then 'title' end
  ], null);
  if cardinality(v_changed) = 0 then
    return to_jsonb(previous);
  end if;

  update public.achievements
  set
    title = r.title,
    slug = r.slug,
    competition_name = r.competition_name,
    organizer = r.organizer,
    level = r.level,
    ranking = r.ranking,
    achievement_date = r.achievement_date,
    description = r.description,
    cover_image = r.cover_image
  where id = p_id
  returning * into r;

  if r.cover_image is distinct from previous.cover_image then
    perform private.release_content_media(previous.cover_image, 'achievement', p_id);
  end if;

  if v_new_cert is distinct from v_prev_cert then
    if v_new_cert is null then
      delete from public.achievement_certificates where achievement_id = p_id;
    else
      insert into public.achievement_certificates (achievement_id, certificate_file)
      values (p_id, v_new_cert)
      on conflict (achievement_id) do update set certificate_file = excluded.certificate_file;
    end if;
    perform private.release_content_media(v_prev_cert, 'achievement_certificate', p_id);
  end if;

  if v_members_changed then
    delete from public.achievement_members where achievement_id = p_id;
    for v_member in select * from jsonb_array_elements(p_changes->'members') loop
      v_m_id := (v_member->>'member_id')::uuid;
      v_m_name := v_member->>'member_name';
      v_m_role := v_member->>'role';
      insert into public.achievement_members (achievement_id, member_id, member_name, role)
      values (p_id, v_m_id, v_m_name, v_m_role);
    end loop;
  end if;

  perform private.write_audit(
    auth.uid(),
    'ACHIEVEMENT_UPDATED',
    'achievement',
    p_id,
    jsonb_build_object('title', previous.title, 'slug', previous.slug),
    jsonb_build_object('title', r.title, 'slug', r.slug, 'changed_fields', to_jsonb(v_changed))
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.delete_achievement(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  previous public.achievements;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.achievements where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  delete from public.achievements where id = p_id;
  perform private.release_content_media_for_record(array['achievement', 'achievement_certificate'], p_id);

  perform private.write_audit(
    auth.uid(),
    'ACHIEVEMENT_DELETED',
    'achievement',
    p_id,
    jsonb_build_object('title', previous.title, 'slug', previous.slug),
    '{}'::jsonb
  );
end;
$$;

create or replace function public.update_project(p_id uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.projects;
  r public.projects;
  v_prev_members jsonb;
  v_new_members jsonb;
  v_members_changed boolean := false;
  v_member jsonb;
  v_m_id uuid;
  v_m_name text;
  v_m_role text;
  v_changed text[];
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.projects where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise check_violation using message = 'Patch project harus berupa objek JSON';
  end if;

  r := previous;
  r.title := coalesce(p_changes->>'title', previous.title);
  r.slug := coalesce(p_changes->>'slug', previous.slug);
  r.summary := coalesce(p_changes->>'summary', previous.summary);
  if p_changes ? 'description' then r.description := coalesce(p_changes->>'description', ''); end if;
  if p_changes ? 'cover_image' then
    r.cover_image := private.validate_content_media(
      p_changes->>'cover_image',
      'image',
      array['poster', 'thumbnail', 'gallery'],
      'project',
      p_id
    );
  end if;
  if p_changes ? 'project_url' then r.project_url := p_changes->>'project_url'; end if;
  if p_changes ? 'repository_url' then r.repository_url := p_changes->>'repository_url'; end if;
  if p_changes ? 'start_date' then r.start_date := (p_changes->>'start_date')::date; end if;
  if p_changes ? 'end_date' then r.end_date := (p_changes->>'end_date')::date; end if;
  if p_changes ? 'status' then r.status := (p_changes->>'status')::public.project_status; end if;
  if p_changes ? 'featured' then r.featured := (p_changes->>'featured')::boolean; end if;

  if p_changes ? 'members' and p_changes->'members' <> 'null'::jsonb then
    if jsonb_typeof(p_changes->'members') <> 'array' then
      raise check_violation using message = 'Daftar member harus berupa array JSON';
    end if;
    for v_member in select * from jsonb_array_elements(p_changes->'members') loop
      if jsonb_typeof(v_member) <> 'object' then
        raise check_violation using message = 'Baris member harus berupa objek JSON';
      end if;
      v_m_id := (v_member->>'member_id')::uuid;
      v_m_name := v_member->>'member_name';
      if v_m_id is null and (v_m_name is null or btrim(v_m_name) = '') then
        raise exception 'Member row must have either member_id or member_name' using errcode = '22023';
      end if;
    end loop;

    select coalesce(jsonb_agg(
      jsonb_build_object('member_id', pm.member_id, 'member_name', pm.member_name, 'role', pm.role)
      order by pm.member_id nulls last, pm.member_name nulls last, pm.role nulls last
    ), '[]'::jsonb)
    into v_prev_members
    from public.project_members pm
    where pm.project_id = p_id;

    select coalesce(jsonb_agg(
      jsonb_build_object(
        'member_id', (elem->>'member_id')::uuid,
        'member_name', elem->>'member_name',
        'role', elem->>'role'
      )
      order by (elem->>'member_id')::uuid nulls last, (elem->>'member_name') nulls last, (elem->>'role') nulls last
    ), '[]'::jsonb)
    into v_new_members
    from jsonb_array_elements(p_changes->'members') as elem;

    v_members_changed := v_new_members is distinct from v_prev_members;
  end if;

  -- Jangan masukkan nama/PII member ke payload audit; catat daftar kolom berubah + URL lama/baru.
  v_changed := array_remove(array[
    case when r.cover_image is distinct from previous.cover_image then 'cover_image' end,
    case when r.description is distinct from previous.description then 'description' end,
    case when r.end_date is distinct from previous.end_date then 'end_date' end,
    case when r.featured is distinct from previous.featured then 'featured' end,
    case when v_members_changed then 'members' end,
    case when r.project_url is distinct from previous.project_url then 'project_url' end,
    case when r.repository_url is distinct from previous.repository_url then 'repository_url' end,
    case when r.slug is distinct from previous.slug then 'slug' end,
    case when r.start_date is distinct from previous.start_date then 'start_date' end,
    case when r.status is distinct from previous.status then 'status' end,
    case when r.summary is distinct from previous.summary then 'summary' end,
    case when r.title is distinct from previous.title then 'title' end
  ], null);
  if cardinality(v_changed) = 0 then
    return to_jsonb(previous);
  end if;

  update public.projects
  set
    title = r.title,
    slug = r.slug,
    summary = r.summary,
    description = r.description,
    cover_image = r.cover_image,
    project_url = r.project_url,
    repository_url = r.repository_url,
    start_date = r.start_date,
    end_date = r.end_date,
    status = r.status,
    featured = r.featured
  where id = p_id
  returning * into r;

  if r.cover_image is distinct from previous.cover_image then
    perform private.release_content_media(previous.cover_image, 'project', p_id);
  end if;

  if v_members_changed then
    delete from public.project_members where project_id = p_id;
    for v_member in select * from jsonb_array_elements(p_changes->'members') loop
      v_m_id := (v_member->>'member_id')::uuid;
      v_m_name := v_member->>'member_name';
      v_m_role := v_member->>'role';
      insert into public.project_members (project_id, member_id, member_name, role)
      values (p_id, v_m_id, v_m_name, v_m_role);
    end loop;
  end if;

  perform private.write_audit(
    auth.uid(),
    'PROJECT_UPDATED',
    'project',
    p_id,
    jsonb_build_object(
      'title', previous.title,
      'slug', previous.slug,
      'project_url', previous.project_url,
      'repository_url', previous.repository_url
    ),
    jsonb_build_object(
      'title', r.title,
      'slug', r.slug,
      'project_url', r.project_url,
      'repository_url', r.repository_url,
      'changed_fields', to_jsonb(v_changed)
    )
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.delete_project(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  previous public.projects;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.projects where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  delete from public.projects where id = p_id;
  perform private.release_content_media_for_record(array['project'], p_id);

  perform private.write_audit(
    auth.uid(),
    'PROJECT_DELETED',
    'project',
    p_id,
    jsonb_build_object('title', previous.title, 'slug', previous.slug),
    '{}'::jsonb
  );
end;
$$;
