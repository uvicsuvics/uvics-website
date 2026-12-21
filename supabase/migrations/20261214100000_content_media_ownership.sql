-- Issue #87 ([S3-BE-09]): Content Media Ownership Across Admins (D45).
-- Intent yang belum terikat (reference_type/reference_id NULL) bersifat privat milik owner_id.
-- Setelah intent terikat ke record konten (reference_type dan reference_id terisi),
-- pengelolaannya mengikuti record konten tersebut: admin aktif mana pun dapat mengirim ulang
-- referensi pada edit record yang sama, membaca intent terikat, dan mempublikasikannya.

create or replace function private.validate_content_media(
  p_ref text,
  p_expected_kind text,
  p_allowed_categories text[],
  p_reference_type text,
  p_reference_id uuid
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_intent private.upload_intents;
begin
  if p_ref is null or btrim(p_ref) = '' then
    return null;
  end if;

  if p_reference_type is null or p_reference_id is null then
    raise exception 'Invalid media reference target' using errcode = '22023';
  end if;

  begin
    v_id := p_ref::uuid;
  exception when invalid_text_representation then
    raise exception 'Invalid media reference: %', p_ref using errcode = '22023';
  end;

  select * into v_intent from private.upload_intents
  where id = v_id
    and status = 'COMPLETED'
    and cleanup_status = 'HELD'
    and (p_expected_kind is null or kind = p_expected_kind)
    and category = any(p_allowed_categories)
  for update;

  if not found then
    raise exception 'Invalid media reference: %', p_ref using errcode = '22023';
  end if;

  if v_intent.reference_id is null and v_intent.reference_type is null then
    if v_actor is null or v_intent.owner_id is distinct from v_actor then
      raise exception 'Media reference not owned: %', p_ref using errcode = '22023';
    end if;

    update private.upload_intents
    set reference_type = p_reference_type,
        reference_id = p_reference_id
    where id = v_id;

    return v_id::text;
  end if;

  if v_intent.reference_id is distinct from p_reference_id
     or v_intent.reference_type is distinct from p_reference_type then
    raise exception 'Media reference already bound: %', p_ref using errcode = '22023';
  end if;

  return v_id::text;
end;
$$;
revoke all on function private.validate_content_media(text, text, text[], text, uuid) from public, anon, authenticated, service_role;

create or replace function public.read_upload_intent(
  p_actor uuid,
  p_session uuid,
  p_intent uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r private.upload_intents;
begin
  if not private.admin_session_is_active(p_actor, p_session) then
    raise insufficient_privilege;
  end if;

  select * into r
  from private.upload_intents
  where id = p_intent
    and (
      owner_id = p_actor
      or (reference_type is not null and reference_id is not null)
    );
  if not found then
    raise no_data_found;
  end if;
  if r.cleanup_status <> 'HELD' then
    raise exception 'Intent cleanup in progress';
  end if;

  return to_jsonb(r);
end;
$$;

create or replace function public.begin_media_publication(
  p_actor uuid,
  p_session uuid,
  p_intent uuid,
  p_reference_type text,
  p_reference_id uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r private.upload_intents;
begin
  if not private.admin_session_is_active(p_actor, p_session) then
    raise insufficient_privilege;
  end if;

  select * into r from private.upload_intents where id = p_intent for update;
  if not found then
    raise no_data_found;
  end if;
  if r.owner_id is distinct from p_actor
     and not (r.reference_type is not null and r.reference_id is not null) then
    raise no_data_found;
  end if;
  if r.cleanup_status <> 'HELD' then
    raise exception 'Intent cleanup in progress';
  end if;
  if r.status <> 'COMPLETED'
     or r.kind <> 'image'
     or r.category not in ('profile', 'poster', 'thumbnail', 'gallery')
     or p_reference_type is null
     or p_reference_type !~ '^[a-z][a-z0-9_]{0,63}$'
     or p_reference_id is null then
    raise exception 'Publication not eligible';
  end if;
  if (r.reference_id is not null or r.reference_type is not null)
     and (r.reference_id is distinct from p_reference_id or r.reference_type is distinct from p_reference_type) then
    raise exception 'Reference conflict';
  end if;
  if r.publication_status = 'PUBLISHING' then
    raise exception 'Publication in progress';
  end if;
  if r.publication_status = 'PUBLIC' then
    return to_jsonb(r);
  end if;

  update private.upload_intents
  set publication_status = 'PUBLISHING',
      published_public_id = 'uvics/published/' || id,
      reference_type = p_reference_type,
      reference_id = p_reference_id
  where id = r.id
  returning * into r;

  return to_jsonb(r);
end;
$$;

create or replace function public.finish_media_publication(
  p_actor uuid,
  p_session uuid,
  p_intent uuid,
  p_asset_id text,
  p_version bigint
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r private.upload_intents;
begin
  if not private.admin_session_is_active(p_actor, p_session) then
    raise insufficient_privilege;
  end if;

  select * into r from private.upload_intents where id = p_intent for update;
  if not found then
    raise no_data_found;
  end if;
  if r.owner_id is distinct from p_actor
     and not (r.reference_type is not null and r.reference_id is not null) then
    raise no_data_found;
  end if;
  if r.cleanup_status <> 'HELD' then
    raise exception 'Intent cleanup in progress';
  end if;
  if r.publication_status = 'PUBLIC' then
    if r.published_asset_id = p_asset_id and r.published_version = p_version then
      return to_jsonb(r);
    end if;
    raise exception 'Publication conflict';
  end if;
  if r.publication_status not in ('PUBLISHING', 'FAILED')
     or p_version is null
     or p_asset_id is null
     or p_version <= 0
     or char_length(p_asset_id) not between 1 and 128 then
    raise exception 'Invalid publication';
  end if;

  update private.upload_intents
  set publication_status = 'PUBLIC',
      published_asset_id = p_asset_id,
      published_version = p_version
  where id = r.id
  returning * into r;

  perform private.write_audit(
    p_actor,
    p_session,
    'MEDIA_PUBLISHED',
    'upload_intent',
    r.id,
    '{}',
    jsonb_build_object('reference_type', r.reference_type, 'reference_id', r.reference_id)
  );

  return to_jsonb(r);
end;
$$;

create or replace function public.fail_media_publication(
  p_actor uuid,
  p_session uuid,
  p_intent uuid
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.admin_session_is_active(p_actor, p_session) then
    raise insufficient_privilege;
  end if;

  update private.upload_intents
  set publication_status = 'FAILED'
  where id = p_intent
    and publication_status = 'PUBLISHING'
    and (
      owner_id = p_actor
      or (reference_type is not null and reference_id is not null)
    );
end;
$$;

revoke all on function
  public.read_upload_intent(uuid, uuid, uuid),
  public.begin_media_publication(uuid, uuid, uuid, text, uuid),
  public.finish_media_publication(uuid, uuid, uuid, text, bigint),
  public.fail_media_publication(uuid, uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.read_upload_intent(uuid, uuid, uuid),
  public.begin_media_publication(uuid, uuid, uuid, text, uuid),
  public.finish_media_publication(uuid, uuid, uuid, text, bigint),
  public.fail_media_publication(uuid, uuid, uuid)
to service_role;
