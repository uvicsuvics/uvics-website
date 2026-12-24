-- Issue #88 ([S3-BE-10]): Block publishing content whose public media intent is not PUBLIC.
-- Covers competitions.poster, achievements.cover_image, projects.cover_image,
-- posts.thumbnail, and events.poster (extended per Diyoncrz18's comment after #100 merged).
-- achievement_certificates.certificate_file intentionally stays private (D21/U18).

create or replace function private.assert_media_is_public(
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
    raise exception 'Media must be published before content'
      using errcode = '22023',
            hint = 'media_not_public';
  end;

  perform 1
  from private.upload_intents
  where id = v_id
    and status = 'COMPLETED'
    and cleanup_status = 'HELD'
    and publication_status = 'PUBLIC'
    and reference_type = p_reference_type
    and reference_id = p_reference_id
  for share;

  if not found then
    raise exception 'Media must be published before content'
      using errcode = '22023',
            hint = 'media_not_public';
  end if;
end;
$$;
revoke all on function private.assert_media_is_public(text, text, uuid) from public, anon, authenticated, service_role;

create or replace function public.publish_competition(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row public.competitions;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into v_row from public.competitions where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if v_row.publication_status = 'PUBLISHED' then
    return;
  end if;

  perform private.assert_media_is_public(v_row.poster, 'competition', p_id);

  update public.competitions set publication_status = 'PUBLISHED' where id = p_id;

  perform private.write_audit(
    auth.uid(),
    'COMPETITION_PUBLISHED',
    'competition',
    p_id,
    jsonb_build_object('publication_status', v_row.publication_status),
    jsonb_build_object('publication_status', 'PUBLISHED')
  );
end;
$$;

create or replace function public.publish_achievement(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row public.achievements;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into v_row from public.achievements where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if v_row.publication_status = 'PUBLISHED' then
    return;
  end if;

  perform private.assert_media_is_public(v_row.cover_image, 'achievement', p_id);

  update public.achievements set publication_status = 'PUBLISHED' where id = p_id;

  perform private.write_audit(
    auth.uid(),
    'ACHIEVEMENT_PUBLISHED',
    'achievement',
    p_id,
    jsonb_build_object('publication_status', v_row.publication_status),
    jsonb_build_object('publication_status', 'PUBLISHED')
  );
end;
$$;

create or replace function public.publish_project(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row public.projects;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into v_row from public.projects where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if v_row.publication_status = 'PUBLISHED' then
    return;
  end if;

  perform private.assert_media_is_public(v_row.cover_image, 'project', p_id);

  update public.projects set publication_status = 'PUBLISHED' where id = p_id;

  perform private.write_audit(
    auth.uid(),
    'PROJECT_PUBLISHED',
    'project',
    p_id,
    jsonb_build_object('publication_status', v_row.publication_status),
    jsonb_build_object('publication_status', 'PUBLISHED')
  );
end;
$$;

create or replace function public.publish_post(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.posts;
  r public.posts;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.posts where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if previous.status = 'PUBLISHED' then
    return to_jsonb(previous);
  end if;

  perform private.assert_media_is_public(previous.thumbnail, 'post', p_id);

  update public.posts
  set
    status = 'PUBLISHED',
    published_at = coalesce(previous.published_at, statement_timestamp())
  where id = p_id
  returning * into r;

  perform private.write_audit(
    auth.uid(),
    'POST_PUBLISHED',
    'post',
    p_id,
    jsonb_build_object('status', previous.status, 'published_at', previous.published_at),
    jsonb_build_object('status', 'PUBLISHED', 'published_at', r.published_at)
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.publish_event(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.events;
  r public.events;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.events where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if previous.publication_status = 'PUBLISHED' then
    return to_jsonb(previous);
  end if;

  perform private.assert_media_is_public(previous.poster, 'event', p_id);

  update public.events set publication_status = 'PUBLISHED' where id = p_id returning * into r;

  perform private.write_audit(
    auth.uid(),
    'EVENT_PUBLISHED',
    'event',
    p_id,
    jsonb_build_object('publication_status', previous.publication_status),
    jsonb_build_object('publication_status', 'PUBLISHED')
  );

  return to_jsonb(r);
end;
$$;
