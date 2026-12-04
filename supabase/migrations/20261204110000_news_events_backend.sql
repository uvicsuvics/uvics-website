-- Issue #77 ([S3-BE-07]): News (posts) and Events backend.
-- Visibilitas memakai public.content_status (D17); lifecycle event memakai public.event_status (PRD §16).
-- Mutasi admin ter-audit mengikuti pola #55/#30; hapus permanen tidak disediakan (PRD §40).

create type public.event_status as enum ('UPCOMING', 'ONGOING', 'FINISHED', 'CANCELLED');

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 255 and char_length(title) <= 255),
  slug text not null unique check (char_length(slug) between 1 and 160 and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  excerpt text not null default '' check (char_length(excerpt) <= 1000),
  content text not null default '' check (char_length(content) <= 50000),
  thumbnail text check (thumbnail is null or char_length(thumbnail) <= 500),
  category text check (category is null or (char_length(btrim(category)) >= 1 and char_length(category) <= 120)),
  author text check (author is null or (char_length(btrim(author)) >= 1 and char_length(author) <= 160)),
  status public.content_status not null default 'DRAFT',
  published_at timestamptz,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint posts_published_at_required_check check (status <> 'PUBLISHED' or published_at is not null)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 255 and char_length(title) <= 255),
  slug text not null unique check (char_length(slug) between 1 and 160 and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '' check (char_length(description) <= 20000),
  location text check (location is null or (char_length(btrim(location)) >= 1 and char_length(location) <= 255)),
  start_at timestamptz not null,
  end_at timestamptz,
  registration_url text check (registration_url is null or (char_length(registration_url) <= 2048 and registration_url ~* '^https?://')),
  poster text check (poster is null or char_length(poster) <= 500),
  status public.event_status not null default 'UPCOMING',
  publication_status public.content_status not null default 'DRAFT',
  featured boolean not null default false,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  constraint events_end_after_start_check check (end_at is null or end_at >= start_at)
);

comment on column public.posts.thumbnail is 'Referensi media (ID upload_intents), bukan URL';
comment on column public.events.poster is 'Referensi media (ID upload_intents), bukan URL';

create index posts_published_idx on public.posts (published_at desc, id desc) where status = 'PUBLISHED';
create index posts_created_idx on public.posts (created_at desc, id desc);
create index events_published_start_idx on public.events (start_at desc, id desc) where publication_status = 'PUBLISHED';
create index events_created_idx on public.events (created_at desc, id desc);

create trigger posts_updated before update on public.posts for each row execute function private.touch_updated_at();
create trigger events_updated before update on public.events for each row execute function private.touch_updated_at();

-- Hak akses & RLS (prinsip least privilege, D02/D13/D41)
revoke all on table public.posts, public.events from public, anon, authenticated, service_role;
grant select on table public.posts, public.events to authenticated, service_role;
grant select (id, title, slug, excerpt, content, thumbnail, category, author, status, published_at) on public.posts to anon;
grant select (id, title, slug, description, location, start_at, end_at, registration_url, poster, status, publication_status, featured) on public.events to anon;

alter table public.posts enable row level security;
alter table public.events enable row level security;

create policy public_read_published_posts on public.posts
  for select to anon, authenticated
  using (status = 'PUBLISHED');
create policy active_admin_read_posts on public.posts
  for select to authenticated
  using ((select private.has_active_admin_session()));

create policy public_read_published_events on public.events
  for select to anon, authenticated
  using (publication_status = 'PUBLISHED');
create policy active_admin_read_events on public.events
  for select to authenticated
  using ((select private.has_active_admin_session()));

-- RPC Admin Berita (posts)
create function public.create_post(p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.posts;
  v_id uuid := gen_random_uuid();
  v_title text;
  v_slug text;
  v_excerpt text;
  v_content text;
  v_thumbnail text;
  v_category text;
  v_author text;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(p_values) is distinct from 'object' then
    raise check_violation using message = 'Payload berita harus berupa objek JSON';
  end if;

  v_title := p_values->>'title';
  v_slug := p_values->>'slug';
  v_excerpt := coalesce(p_values->>'excerpt', '');
  v_content := coalesce(p_values->>'content', '');
  v_thumbnail := private.validate_content_media(
    p_values->>'thumbnail',
    'image',
    array['poster', 'thumbnail', 'gallery'],
    'post',
    v_id
  );
  v_category := p_values->>'category';
  v_author := p_values->>'author';

  insert into public.posts (
    id, title, slug, excerpt, content, thumbnail, category, author, status, published_at
  ) values (
    v_id, v_title, v_slug, v_excerpt, v_content, v_thumbnail, v_category, v_author, 'DRAFT', null
  ) returning * into r;

  perform private.write_audit(
    auth.uid(),
    'POST_CREATED',
    'post',
    r.id,
    '{}'::jsonb,
    jsonb_build_object('title', r.title, 'slug', r.slug)
  );

  return to_jsonb(r);
end;
$$;

create function public.update_post(p_id uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.posts;
  r public.posts;
  v_changed text[];
  v_old_media_id uuid;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.posts where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise check_violation using message = 'Patch berita harus berupa objek JSON';
  end if;

  r := previous;
  r.title := coalesce(p_changes->>'title', previous.title);
  r.slug := coalesce(p_changes->>'slug', previous.slug);
  if p_changes ? 'excerpt' then r.excerpt := coalesce(p_changes->>'excerpt', ''); end if;
  if p_changes ? 'content' then r.content := coalesce(p_changes->>'content', ''); end if;
  if p_changes ? 'thumbnail' then
    r.thumbnail := private.validate_content_media(
      p_changes->>'thumbnail',
      'image',
      array['poster', 'thumbnail', 'gallery'],
      'post',
      p_id
    );
  end if;
  if p_changes ? 'category' then r.category := p_changes->>'category'; end if;
  if p_changes ? 'author' then r.author := p_changes->>'author'; end if;

  v_changed := array_remove(array[
    case when r.author is distinct from previous.author then 'author' end,
    case when r.category is distinct from previous.category then 'category' end,
    case when r.content is distinct from previous.content then 'content' end,
    case when r.excerpt is distinct from previous.excerpt then 'excerpt' end,
    case when r.slug is distinct from previous.slug then 'slug' end,
    case when r.thumbnail is distinct from previous.thumbnail then 'thumbnail' end,
    case when r.title is distinct from previous.title then 'title' end
  ], null);
  if cardinality(v_changed) = 0 then
    return to_jsonb(previous);
  end if;

  update public.posts
  set
    title = r.title,
    slug = r.slug,
    excerpt = r.excerpt,
    content = r.content,
    thumbnail = r.thumbnail,
    category = r.category,
    author = r.author
  where id = p_id
  returning * into r;

  if r.thumbnail is distinct from previous.thumbnail and previous.thumbnail is not null then
    begin
      v_old_media_id := previous.thumbnail::uuid;
      update private.upload_intents
      set reference_type = null,
          reference_id = null
      where id = v_old_media_id
        and reference_type = 'post'
        and reference_id = p_id
        and publication_status <> 'PUBLISHING';
    exception when invalid_text_representation then
      null;
    end;
  end if;

  perform private.write_audit(
    auth.uid(),
    'POST_UPDATED',
    'post',
    p_id,
    jsonb_build_object('title', previous.title, 'slug', previous.slug),
    jsonb_build_object('title', r.title, 'slug', r.slug, 'changed_fields', to_jsonb(v_changed))
  );

  return to_jsonb(r);
end;
$$;

create function public.publish_post(p_id uuid)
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
    jsonb_build_object('status', previous.status),
    jsonb_build_object('status', 'PUBLISHED')
  );

  return to_jsonb(r);
end;
$$;

create function public.archive_post(p_id uuid)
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

  if previous.status = 'ARCHIVED' then
    return to_jsonb(previous);
  end if;

  update public.posts set status = 'ARCHIVED' where id = p_id returning * into r;

  perform private.write_audit(
    auth.uid(),
    'POST_ARCHIVED',
    'post',
    p_id,
    jsonb_build_object('status', previous.status),
    jsonb_build_object('status', 'ARCHIVED')
  );

  return to_jsonb(r);
end;
$$;

-- RPC Admin Event (events)
create function public.create_event(p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.events;
  v_id uuid := gen_random_uuid();
  v_title text;
  v_slug text;
  v_description text;
  v_location text;
  v_start_at timestamptz;
  v_end_at timestamptz;
  v_reg_url text;
  v_poster text;
  v_status public.event_status;
  v_featured boolean;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(p_values) is distinct from 'object' then
    raise check_violation using message = 'Payload event harus berupa objek JSON';
  end if;

  v_title := p_values->>'title';
  v_slug := p_values->>'slug';
  v_description := coalesce(p_values->>'description', '');
  v_location := p_values->>'location';
  v_start_at := (p_values->>'start_at')::timestamptz;
  v_end_at := (p_values->>'end_at')::timestamptz;
  v_reg_url := p_values->>'registration_url';
  v_poster := private.validate_content_media(
    p_values->>'poster',
    'image',
    array['poster', 'thumbnail', 'gallery'],
    'event',
    v_id
  );
  v_status := coalesce((p_values->>'status')::public.event_status, 'UPCOMING');
  v_featured := coalesce((p_values->>'featured')::boolean, false);

  insert into public.events (
    id, title, slug, description, location, start_at, end_at, registration_url, poster, status, publication_status, featured
  ) values (
    v_id, v_title, v_slug, v_description, v_location, v_start_at, v_end_at, v_reg_url, v_poster, v_status, 'DRAFT', v_featured
  ) returning * into r;

  perform private.write_audit(
    auth.uid(),
    'EVENT_CREATED',
    'event',
    r.id,
    '{}'::jsonb,
    jsonb_build_object(
      'title', r.title,
      'slug', r.slug,
      'registration_url', r.registration_url
    )
  );

  return to_jsonb(r);
end;
$$;

create function public.update_event(p_id uuid, p_changes jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  previous public.events;
  r public.events;
  v_changed text[];
  v_old_media_id uuid;
begin
  if not private.has_active_admin_session() then
    raise insufficient_privilege;
  end if;

  select * into previous from public.events where id = p_id for update;
  if not found then
    raise no_data_found;
  end if;
  if jsonb_typeof(p_changes) is distinct from 'object' then
    raise check_violation using message = 'Patch event harus berupa objek JSON';
  end if;

  r := previous;
  r.title := coalesce(p_changes->>'title', previous.title);
  r.slug := coalesce(p_changes->>'slug', previous.slug);
  if p_changes ? 'description' then r.description := coalesce(p_changes->>'description', ''); end if;
  if p_changes ? 'location' then r.location := p_changes->>'location'; end if;
  if p_changes ? 'start_at' then r.start_at := (p_changes->>'start_at')::timestamptz; end if;
  if p_changes ? 'end_at' then r.end_at := (p_changes->>'end_at')::timestamptz; end if;
  if p_changes ? 'registration_url' then r.registration_url := p_changes->>'registration_url'; end if;
  if p_changes ? 'poster' then
    r.poster := private.validate_content_media(
      p_changes->>'poster',
      'image',
      array['poster', 'thumbnail', 'gallery'],
      'event',
      p_id
    );
  end if;
  if p_changes ? 'status' then r.status := (p_changes->>'status')::public.event_status; end if;
  if p_changes ? 'featured' then r.featured := (p_changes->>'featured')::boolean; end if;

  v_changed := array_remove(array[
    case when r.description is distinct from previous.description then 'description' end,
    case when r.end_at is distinct from previous.end_at then 'end_at' end,
    case when r.featured is distinct from previous.featured then 'featured' end,
    case when r.location is distinct from previous.location then 'location' end,
    case when r.poster is distinct from previous.poster then 'poster' end,
    case when r.registration_url is distinct from previous.registration_url then 'registration_url' end,
    case when r.slug is distinct from previous.slug then 'slug' end,
    case when r.start_at is distinct from previous.start_at then 'start_at' end,
    case when r.status is distinct from previous.status then 'status' end,
    case when r.title is distinct from previous.title then 'title' end
  ], null);
  if cardinality(v_changed) = 0 then
    return to_jsonb(previous);
  end if;

  update public.events
  set
    title = r.title,
    slug = r.slug,
    description = r.description,
    location = r.location,
    start_at = r.start_at,
    end_at = r.end_at,
    registration_url = r.registration_url,
    poster = r.poster,
    status = r.status,
    featured = r.featured
  where id = p_id
  returning * into r;

  if r.poster is distinct from previous.poster and previous.poster is not null then
    begin
      v_old_media_id := previous.poster::uuid;
      update private.upload_intents
      set reference_type = null,
          reference_id = null
      where id = v_old_media_id
        and reference_type = 'event'
        and reference_id = p_id
        and publication_status <> 'PUBLISHING';
    exception when invalid_text_representation then
      null;
    end;
  end if;

  perform private.write_audit(
    auth.uid(),
    'EVENT_UPDATED',
    'event',
    p_id,
    jsonb_build_object(
      'title', previous.title,
      'slug', previous.slug,
      'registration_url', previous.registration_url
    ),
    jsonb_build_object(
      'title', r.title,
      'slug', r.slug,
      'registration_url', r.registration_url,
      'changed_fields', to_jsonb(v_changed)
    )
  );

  return to_jsonb(r);
end;
$$;

create function public.publish_event(p_id uuid)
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

create function public.archive_event(p_id uuid)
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

  if previous.publication_status = 'ARCHIVED' then
    return to_jsonb(previous);
  end if;

  update public.events set publication_status = 'ARCHIVED' where id = p_id returning * into r;

  perform private.write_audit(
    auth.uid(),
    'EVENT_ARCHIVED',
    'event',
    p_id,
    jsonb_build_object('publication_status', previous.publication_status),
    jsonb_build_object('publication_status', 'ARCHIVED')
  );

  return to_jsonb(r);
end;
$$;

-- Hak eksekusi RPC hanya untuk authenticated
revoke all on function
  public.create_post(jsonb),
  public.update_post(uuid, jsonb),
  public.publish_post(uuid),
  public.archive_post(uuid),
  public.create_event(jsonb),
  public.update_event(uuid, jsonb),
  public.publish_event(uuid),
  public.archive_event(uuid)
from public, anon, service_role;

grant execute on function
  public.create_post(jsonb),
  public.update_post(uuid, jsonb),
  public.publish_post(uuid),
  public.archive_post(uuid),
  public.create_event(jsonb),
  public.update_event(uuid, jsonb),
  public.publish_event(uuid),
  public.archive_event(uuid)
to authenticated;
