-- Issue #115 ([S4-BE-08]): Achievement Project Link, Featured and Category (D40).
-- Menambahkan achievements.project_id (FK on delete set null + index), achievements.featured,
-- achievements.category, dan projects.category. Kolom project_id mentah tidak di-grant ke
-- anon/authenticated agar relasi ke project non-PUBLISHED tidak bocor; proyeksi publik hanya
-- keluar lewat read_public_achievement_projects() bila kedua sisi PUBLISHED (pola D28).

alter table public.achievements
  add column project_id uuid references public.projects(id) on delete set null,
  add column featured boolean not null default false,
  add column category text check (category is null or (char_length(btrim(category)) >= 1 and char_length(category) <= 120));

create index achievements_project_id_idx on public.achievements (project_id);

alter table public.projects
  add column category text check (category is null or (char_length(btrim(category)) >= 1 and char_length(category) <= 120));

-- Grant kolom eksplisit (D40, pola D21/D28): project_id mentah tertutup untuk anon & authenticated.
revoke select on public.achievements from public, anon, authenticated;
grant select (
  id, title, slug, competition_name, organizer, level, ranking, achievement_date,
  description, cover_image, publication_status, featured, category, created_at, updated_at
) on public.achievements to anon, authenticated;

revoke select on public.projects from public, anon;
grant select (
  id, title, slug, summary, description, cover_image, project_url, repository_url,
  start_date, end_date, status, publication_status, featured, category, created_at, updated_at
) on public.projects to anon;

-- Proyeksi publik relasi achievement -> project (pola D28 read_public_program_departments).
create function public.read_public_achievement_projects()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(
      a.id::text,
      jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title)
    ),
    '{}'::jsonb
  )
  from public.achievements as a
  join public.projects as p on p.id = a.project_id
  where a.publication_status = 'PUBLISHED'
    and p.publication_status = 'PUBLISHED';
$$;

revoke all on function public.read_public_achievement_projects()
  from public, anon, authenticated, service_role;
grant execute on function public.read_public_achievement_projects()
  to anon, authenticated;

-- Helper privat validasi input JSONB untuk project_id pada mutasi admin achievement.
create function private.achievement_project_id(p_value jsonb)
returns uuid
language plpgsql immutable set search_path = ''
as $$
declare
  value_text text := p_value #>> '{}';
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return null;
  end if;

  if jsonb_typeof(p_value) <> 'string'
     or value_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise check_violation using message = 'project_id tidak valid';
  end if;

  return value_text::uuid;
end;
$$;
revoke all on function private.achievement_project_id(jsonb)
  from public, anon, authenticated, service_role;

-- Achievements RPC mutations & admin detail (basis: 20261128100000 & 20261212100000).
create or replace function public.create_achievement(p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.achievements;
  v_id uuid := gen_random_uuid();
  v_title text;
  v_slug text;
  v_comp_name text;
  v_organizer text;
  v_level public.content_level;
  v_ranking text;
  v_date date;
  v_description text;
  v_cover text;
  v_cert text;
  v_project_id uuid;
  v_featured boolean := false;
  v_category text;
  v_member jsonb;
  v_m_id uuid;
  v_m_name text;
  v_m_role text;
  v_created_fields text[];
  v_audit jsonb;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(p_values) is distinct from 'object' then
    raise check_violation using message = 'Payload prestasi harus berupa objek JSON';
  end if;

  v_title := p_values->>'title';
  v_slug := p_values->>'slug';
  v_comp_name := p_values->>'competition_name';
  v_organizer := p_values->>'organizer';
  v_level := (p_values->>'level')::public.content_level;
  v_ranking := p_values->>'ranking';
  v_date := (p_values->>'achievement_date')::date;
  v_description := coalesce(p_values->>'description', '');
  v_project_id := private.achievement_project_id(p_values->'project_id');

  if p_values ? 'featured' and jsonb_typeof(p_values->'featured') <> 'null' then
    if jsonb_typeof(p_values->'featured') <> 'boolean' then
      raise check_violation using message = 'featured harus berupa boolean';
    end if;
    v_featured := (p_values->>'featured')::boolean;
  end if;

  if p_values ? 'category' and jsonb_typeof(p_values->'category') <> 'null' then
    if jsonb_typeof(p_values->'category') <> 'string' then
      raise check_violation using message = 'category harus berupa teks';
    end if;
    v_category := p_values->>'category';
  end if;

  v_cover := private.validate_content_media(
    p_values->>'cover_image',
    'image',
    array['poster', 'thumbnail', 'gallery'],
    'achievement',
    v_id
  );

  insert into public.achievements (
    id, title, slug, competition_name, organizer, level, ranking, achievement_date,
    description, cover_image, project_id, featured, category, publication_status
  ) values (
    v_id, v_title, v_slug, v_comp_name, v_organizer, v_level, v_ranking, v_date,
    v_description, v_cover, v_project_id, v_featured, v_category, 'DRAFT'
  ) returning * into r;

  if p_values ? 'certificate_file' and p_values->>'certificate_file' is not null and btrim(p_values->>'certificate_file') <> '' then
    v_cert := private.validate_content_media(
      p_values->>'certificate_file',
      null,
      array['certificate'],
      'achievement_certificate',
      r.id
    );
    insert into public.achievement_certificates (achievement_id, certificate_file)
    values (r.id, v_cert);
  end if;

  if p_values ? 'members' and p_values->'members' <> 'null'::jsonb then
    if jsonb_typeof(p_values->'members') <> 'array' then
      raise check_violation using message = 'Daftar member harus berupa array JSON';
    end if;
    for v_member in select * from jsonb_array_elements(p_values->'members') loop
      if jsonb_typeof(v_member) <> 'object' then
        raise check_violation using message = 'Baris member harus berupa objek JSON';
      end if;
      v_m_id := (v_member->>'member_id')::uuid;
      v_m_name := v_member->>'member_name';
      v_m_role := v_member->>'role';
      if v_m_id is null and (v_m_name is null or btrim(v_m_name) = '') then
        raise exception 'Member row must have either member_id or member_name' using errcode = '22023';
      end if;
      insert into public.achievement_members (achievement_id, member_id, member_name, role)
      values (r.id, v_m_id, v_m_name, v_m_role);
    end loop;
  end if;

  v_created_fields := array_remove(array[
    case when r.category is not null then 'category' end,
    case when r.featured then 'featured' end,
    case when r.project_id is not null then 'project_id' end
  ], null);
  v_audit := jsonb_build_object('title', r.title, 'slug', r.slug);
  if cardinality(v_created_fields) > 0 then
    v_audit := v_audit || jsonb_build_object('changed_fields', to_jsonb(v_created_fields));
  end if;

  perform private.write_audit(
    auth.uid(),
    'ACHIEVEMENT_CREATED',
    'achievement',
    r.id,
    '{}'::jsonb,
    v_audit
  );

  return to_jsonb(r);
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
  if p_changes ? 'project_id' then
    r.project_id := private.achievement_project_id(p_changes->'project_id');
  end if;
  if p_changes ? 'featured' then
    if jsonb_typeof(p_changes->'featured') <> 'boolean' then
      raise check_violation using message = 'featured harus berupa boolean';
    end if;
    r.featured := (p_changes->>'featured')::boolean;
  end if;
  if p_changes ? 'category' then
    if jsonb_typeof(p_changes->'category') = 'null' then
      r.category := null;
    elsif jsonb_typeof(p_changes->'category') <> 'string' then
      raise check_violation using message = 'category harus berupa teks';
    else
      r.category := p_changes->>'category';
    end if;
  end if;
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
    case when r.category is distinct from previous.category then 'category' end,
    case when v_new_cert is distinct from v_prev_cert then 'certificate_file' end,
    case when r.competition_name is distinct from previous.competition_name then 'competition_name' end,
    case when r.cover_image is distinct from previous.cover_image then 'cover_image' end,
    case when r.description is distinct from previous.description then 'description' end,
    case when r.featured is distinct from previous.featured then 'featured' end,
    case when r.level is distinct from previous.level then 'level' end,
    case when v_members_changed then 'members' end,
    case when r.organizer is distinct from previous.organizer then 'organizer' end,
    case when r.project_id is distinct from previous.project_id then 'project_id' end,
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
    cover_image = r.cover_image,
    project_id = r.project_id,
    featured = r.featured,
    category = r.category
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

create or replace function public.get_admin_achievement(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ach public.achievements;
  v_cert text;
  v_members jsonb;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into v_ach from public.achievements where id = p_id;
  if not found then
    raise no_data_found;
  end if;

  select certificate_file into v_cert from public.achievement_certificates where achievement_id = p_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', am.id,
    'member_id', am.member_id,
    'member_name', am.member_name,
    'role', am.role,
    'created_at', am.created_at
  ) order by am.created_at, am.id), '[]'::jsonb)
  into v_members
  from public.achievement_members am
  where am.achievement_id = p_id;

  return jsonb_build_object(
    'id', v_ach.id,
    'title', v_ach.title,
    'slug', v_ach.slug,
    'competition_name', v_ach.competition_name,
    'organizer', v_ach.organizer,
    'level', v_ach.level,
    'ranking', v_ach.ranking,
    'achievement_date', v_ach.achievement_date,
    'description', v_ach.description,
    'cover_image', v_ach.cover_image,
    'project_id', v_ach.project_id,
    'featured', v_ach.featured,
    'category', v_ach.category,
    'publication_status', v_ach.publication_status,
    'certificate_file', v_cert,
    'members', v_members,
    'created_at', v_ach.created_at,
    'updated_at', v_ach.updated_at
  );
end;
$$;

-- Projects RPC mutations & admin detail (basis: 20261128100000 & 20261212100000).
create or replace function public.create_project(p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.projects;
  v_id uuid := gen_random_uuid();
  v_title text;
  v_slug text;
  v_summary text;
  v_description text;
  v_category text;
  v_cover text;
  v_proj_url text;
  v_repo_url text;
  v_start_date date;
  v_end_date date;
  v_status public.project_status;
  v_featured boolean;
  v_member jsonb;
  v_m_id uuid;
  v_m_name text;
  v_m_role text;
  v_audit jsonb;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(p_values) is distinct from 'object' then
    raise check_violation using message = 'Payload project harus berupa objek JSON';
  end if;

  v_title := p_values->>'title';
  v_slug := p_values->>'slug';
  v_summary := p_values->>'summary';
  v_description := coalesce(p_values->>'description', '');
  if p_values ? 'category' and jsonb_typeof(p_values->'category') <> 'null' then
    if jsonb_typeof(p_values->'category') <> 'string' then
      raise check_violation using message = 'category harus berupa teks';
    end if;
    v_category := p_values->>'category';
  end if;
  v_cover := private.validate_content_media(
    p_values->>'cover_image',
    'image',
    array['poster', 'thumbnail', 'gallery'],
    'project',
    v_id
  );
  v_proj_url := p_values->>'project_url';
  v_repo_url := p_values->>'repository_url';
  v_start_date := (p_values->>'start_date')::date;
  v_end_date := (p_values->>'end_date')::date;
  v_status := coalesce((p_values->>'status')::public.project_status, 'PLANNED');
  v_featured := coalesce((p_values->>'featured')::boolean, false);

  insert into public.projects (
    id, title, slug, summary, description, category, cover_image, project_url, repository_url,
    start_date, end_date, status, publication_status, featured
  ) values (
    v_id, v_title, v_slug, v_summary, v_description, v_category, v_cover, v_proj_url, v_repo_url,
    v_start_date, v_end_date, v_status, 'DRAFT', v_featured
  ) returning * into r;

  if p_values ? 'members' and p_values->'members' <> 'null'::jsonb then
    if jsonb_typeof(p_values->'members') <> 'array' then
      raise check_violation using message = 'Daftar member harus berupa array JSON';
    end if;
    for v_member in select * from jsonb_array_elements(p_values->'members') loop
      if jsonb_typeof(v_member) <> 'object' then
        raise check_violation using message = 'Baris member harus berupa objek JSON';
      end if;
      v_m_id := (v_member->>'member_id')::uuid;
      v_m_name := v_member->>'member_name';
      v_m_role := v_member->>'role';
      if v_m_id is null and (v_m_name is null or btrim(v_m_name) = '') then
        raise exception 'Member row must have either member_id or member_name' using errcode = '22023';
      end if;
      insert into public.project_members (project_id, member_id, member_name, role)
      values (r.id, v_m_id, v_m_name, v_m_role);
    end loop;
  end if;

  v_audit := jsonb_build_object(
    'title', r.title,
    'slug', r.slug,
    'project_url', r.project_url,
    'repository_url', r.repository_url
  );
  if r.category is not null then
    v_audit := v_audit || jsonb_build_object('changed_fields', jsonb_build_array('category'));
  end if;

  perform private.write_audit(
    auth.uid(),
    'PROJECT_CREATED',
    'project',
    r.id,
    '{}'::jsonb,
    v_audit
  );

  return to_jsonb(r);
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
  if p_changes ? 'category' then
    if jsonb_typeof(p_changes->'category') = 'null' then
      r.category := null;
    elsif jsonb_typeof(p_changes->'category') <> 'string' then
      raise check_violation using message = 'category harus berupa teks';
    else
      r.category := p_changes->>'category';
    end if;
  end if;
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
    case when r.category is distinct from previous.category then 'category' end,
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
    category = r.category,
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

create or replace function public.get_admin_project(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_proj public.projects;
  v_members jsonb;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into v_proj from public.projects where id = p_id;
  if not found then
    raise no_data_found;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', pm.id,
    'member_id', pm.member_id,
    'member_name', pm.member_name,
    'role', pm.role,
    'created_at', pm.created_at
  ) order by pm.created_at, pm.id), '[]'::jsonb)
  into v_members
  from public.project_members pm
  where pm.project_id = p_id;

  return jsonb_build_object(
    'id', v_proj.id,
    'title', v_proj.title,
    'slug', v_proj.slug,
    'summary', v_proj.summary,
    'description', v_proj.description,
    'category', v_proj.category,
    'cover_image', v_proj.cover_image,
    'project_url', v_proj.project_url,
    'repository_url', v_proj.repository_url,
    'start_date', v_proj.start_date,
    'end_date', v_proj.end_date,
    'status', v_proj.status,
    'publication_status', v_proj.publication_status,
    'featured', v_proj.featured,
    'members', v_members,
    'created_at', v_proj.created_at,
    'updated_at', v_proj.updated_at
  );
end;
$$;
