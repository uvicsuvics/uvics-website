-- Issue #89 ([S3-BE-11]): Archive Audited Competitions, Achievements and Projects.
-- Menambahkan RPC archive_competition, archive_achievement, dan archive_project mengikuti pola
-- archive_page/archive_program: cek sesi admin aktif, kunci baris, idempoten saat ARCHIVED,
-- dan menulis audit *_ARCHIVED dalam satu transaksi. Konten ARCHIVED tetap boleh di-publish_*
-- lagi seperti pages dan programs, sehingga referensi media tidak dilepas saat arsip.

create function public.archive_competition(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.competitions;
  r public.competitions;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.competitions where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if previous.publication_status = 'ARCHIVED' then
    return to_jsonb(previous);
  end if;

  update public.competitions
  set publication_status = 'ARCHIVED'
  where id = p_id
  returning * into r;

  perform private.write_audit(
    auth.uid(),
    'COMPETITION_ARCHIVED',
    'competition',
    p_id,
    jsonb_build_object('publication_status', previous.publication_status),
    jsonb_build_object('publication_status', 'ARCHIVED')
  );

  return to_jsonb(r);
end;
$$;

create function public.archive_achievement(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.achievements;
  r public.achievements;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.achievements where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if previous.publication_status = 'ARCHIVED' then
    return to_jsonb(previous);
  end if;

  update public.achievements
  set publication_status = 'ARCHIVED'
  where id = p_id
  returning * into r;

  perform private.write_audit(
    auth.uid(),
    'ACHIEVEMENT_ARCHIVED',
    'achievement',
    p_id,
    jsonb_build_object('publication_status', previous.publication_status),
    jsonb_build_object('publication_status', 'ARCHIVED')
  );

  return to_jsonb(r);
end;
$$;

create function public.archive_project(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.projects;
  r public.projects;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.projects where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;

  if previous.publication_status = 'ARCHIVED' then
    return to_jsonb(previous);
  end if;

  update public.projects
  set publication_status = 'ARCHIVED'
  where id = p_id
  returning * into r;

  perform private.write_audit(
    auth.uid(),
    'PROJECT_ARCHIVED',
    'project',
    p_id,
    jsonb_build_object('publication_status', previous.publication_status),
    jsonb_build_object('publication_status', 'ARCHIVED')
  );

  return to_jsonb(r);
end;
$$;

revoke all on function
  public.archive_competition(uuid),
  public.archive_achievement(uuid),
  public.archive_project(uuid)
from public, anon, service_role;

grant execute on function
  public.archive_competition(uuid),
  public.archive_achievement(uuid),
  public.archive_project(uuid)
to authenticated;
