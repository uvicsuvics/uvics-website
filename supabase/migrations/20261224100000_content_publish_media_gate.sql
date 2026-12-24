-- Issue #88 ([S3-BE-10]): konten PUBLISHED tidak pernah merujuk gambar yang belum PUBLIC.
-- Satu trigger menjaga publish_*, update_*, dan SQL operator, sehingga badan RPC tidak perlu disalin ulang.
-- achievement_certificates.certificate_file sengaja tetap privat (D21/U18).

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

-- Argumen trigger: reference_type, kolom gambar, kolom status publikasi.
create function private.require_public_media() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := to_jsonb(new);
  v_old jsonb;
begin
  if v_new->>tg_argv[2] <> 'PUBLISHED' then
    return new;
  end if;

  -- Baris yang sudah terbit dengan gambar yang sama tetap bisa diubah (mis. memperbaiki judul).
  if tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    if v_old->>tg_argv[2] = 'PUBLISHED' and v_old->>tg_argv[1] is not distinct from v_new->>tg_argv[1] then
      return new;
    end if;
  end if;

  perform private.assert_media_is_public(v_new->>tg_argv[1], tg_argv[0], new.id);
  return new;
end;
$$;
revoke all on function private.require_public_media() from public, anon, authenticated, service_role;

create trigger competitions_public_media before insert or update on public.competitions
  for each row execute function private.require_public_media('competition', 'poster', 'publication_status');
create trigger achievements_public_media before insert or update on public.achievements
  for each row execute function private.require_public_media('achievement', 'cover_image', 'publication_status');
create trigger projects_public_media before insert or update on public.projects
  for each row execute function private.require_public_media('project', 'cover_image', 'publication_status');
create trigger posts_public_media before insert or update on public.posts
  for each row execute function private.require_public_media('post', 'thumbnail', 'status');
create trigger events_public_media before insert or update on public.events
  for each row execute function private.require_public_media('event', 'poster', 'publication_status');
