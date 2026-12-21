begin;
insert into auth.users values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.admins(id,name,is_active) values('00000000-0000-4000-8000-000000000001','Fixture',true),('00000000-0000-4000-8000-000000000002','Other fixture',true);
insert into auth.sessions values('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001',statement_timestamp());
do $$
declare u uuid:='00000000-0000-4000-8000-000000000001'; s uuid:='00000000-0000-4000-8000-000000000011'; i uuid; r jsonb; n integer;
begin
 r:=public.create_upload_intent(u,s,'poster','image');i:=(r->>'id')::uuid;
 -- Cleanup cannot free a signature slot before its replay horizon.
 begin perform private.claim_media_cleanup(i);raise exception 'early cleanup allowed';exception when check_violation then null;end;
 r:=public.complete_upload_intent(u,s,i,'fixture-asset',1,'png',100,10,10);
 if r->>'status'<>'COMPLETED' then raise exception 'valid completion failed';end if;
 perform public.complete_upload_intent(u,s,i,'fixture-asset',1,'png',100,10,10);
 select count(*) into n from public.audit_logs where entity_id=i and action='MEDIA_COMPLETED';
 if n<>1 then raise exception 'duplicate completion audit';end if;
 begin perform public.complete_upload_intent(u,s,i,'other-asset',1,'png',100,10,10);raise check_violation;exception when raise_exception then null;end;
 perform public.begin_media_publication(u,s,i,'fixture',gen_random_uuid());
 begin perform public.begin_media_publication(u,s,i,'fixture',(select reference_id from private.upload_intents where id=i));raise check_violation;exception when raise_exception then null;end;
 update private.upload_intents set issued_at=issued_at-interval '66 minutes',expires_at=expires_at-interval '66 minutes',cleanup_not_before=cleanup_not_before-interval '66 minutes' where id=i;
 begin perform private.claim_media_cleanup(i);raise exception 'referenced cleanup allowed';exception when check_violation then null;end;
 r:=public.create_upload_intent(u,s,'profile','image');i:=(r->>'id')::uuid;
 r:=public.complete_upload_intent(u,s,i,'null-metadata',1,'png',null,10,10);
 if r->>'status'<>'REJECTED' then raise exception 'null metadata accepted';end if;
 r:=public.create_upload_intent(u,s,'document','pdf');i:=(r->>'id')::uuid;
 update private.upload_intents set issued_at=issued_at-interval '66 minutes',expires_at=expires_at-interval '66 minutes',cleanup_not_before=cleanup_not_before-interval '66 minutes' where id=i;
 r:=public.complete_upload_intent(u,s,i,'expired',1,'pdf',100,0,0);
 if r->>'status'<>'EXPIRED' then raise exception 'expired completion accepted';end if;
 perform private.claim_media_cleanup(i);
 begin perform public.begin_media_publication(u,s,i,'fixture',gen_random_uuid());raise check_violation;exception when raise_exception then null;end;
 if (select cleanup_status from private.upload_intents where id=i)<>'READY' then raise exception 'cleanup claim missing';end if;
 -- Audit media service RPC membawa session terverifikasi.
 r:=public.create_upload_intent(u,s,'gallery','image');i:=(r->>'id')::uuid;
 perform public.complete_upload_intent(u,s,i,'session-asset',1,'png',100,10,10);
 perform public.begin_media_publication(u,s,i,'fixture',gen_random_uuid());
 perform public.finish_media_publication(u,s,i,'session-published',1);
 if (select count(*) from public.audit_logs where entity_id=i and session_id=s and action in('MEDIA_COMPLETED','MEDIA_PUBLISHED'))<>2 then raise exception 'media audit session missing';end if;
end$$;

-- Issue #87 (D45): Kepemilikan media konten lintas admin aktif, non-admin, sesi tidak sah, dan anon
insert into auth.users values
  ('00000000-0000-4000-8000-000000000003'),
  ('00000000-0000-4000-8000-000000000004');
insert into public.admins(id, name, is_active) values
  ('00000000-0000-4000-8000-000000000004', 'Inactive admin', false);
insert into auth.sessions values
  ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000002', statement_timestamp()),
  ('00000000-0000-4000-8000-000000000023', '00000000-0000-4000-8000-000000000002', statement_timestamp() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000033', '00000000-0000-4000-8000-000000000003', statement_timestamp()),
  ('00000000-0000-4000-8000-000000000044', '00000000-0000-4000-8000-000000000004', statement_timestamp());

-- Admin A membuat intent upload: sebagian akan dibiarkan belum terikat, sebagian diikat ke konten
do $$
declare
  u_a uuid := '00000000-0000-4000-8000-000000000001';
  s_a uuid := '00000000-0000-4000-8000-000000000011';
  v_unbound_img uuid;
  v_unbound_cert uuid;
  v_pending_a uuid;
  v_unbound_pub uuid;
  v_comp_img uuid;
  v_ach_img uuid;
  v_ach_cert uuid;
  v_proj_img uuid;
begin
  v_unbound_img := (public.create_upload_intent(u_a, s_a, 'poster', 'image')->>'id')::uuid;
  perform public.complete_upload_intent(u_a, s_a, v_unbound_img, 'own-unbound-img', 1, 'png', 1000, 100, 100);

  v_unbound_cert := (public.create_upload_intent(u_a, s_a, 'certificate', 'pdf')->>'id')::uuid;
  perform public.complete_upload_intent(u_a, s_a, v_unbound_cert, 'own-unbound-cert', 1, 'pdf', 2000, 0, 0);

  v_pending_a := (public.create_upload_intent(u_a, s_a, 'poster', 'image')->>'id')::uuid;

  v_unbound_pub := (public.create_upload_intent(u_a, s_a, 'poster', 'image')->>'id')::uuid;
  perform public.complete_upload_intent(u_a, s_a, v_unbound_pub, 'own-unbound-pub', 1, 'png', 1000, 100, 100);
  update private.upload_intents set publication_status = 'PUBLISHING' where id = v_unbound_pub;

  v_comp_img := (public.create_upload_intent(u_a, s_a, 'poster', 'image')->>'id')::uuid;
  perform public.complete_upload_intent(u_a, s_a, v_comp_img, 'own-comp-img', 1, 'png', 1000, 100, 100);

  v_ach_img := (public.create_upload_intent(u_a, s_a, 'thumbnail', 'image')->>'id')::uuid;
  perform public.complete_upload_intent(u_a, s_a, v_ach_img, 'own-ach-img', 1, 'jpg', 1000, 100, 100);

  v_ach_cert := (public.create_upload_intent(u_a, s_a, 'certificate', 'pdf')->>'id')::uuid;
  perform public.complete_upload_intent(u_a, s_a, v_ach_cert, 'own-ach-cert', 1, 'pdf', 3000, 0, 0);

  v_proj_img := (public.create_upload_intent(u_a, s_a, 'gallery', 'image')->>'id')::uuid;
  perform public.complete_upload_intent(u_a, s_a, v_proj_img, 'own-proj-img', 1, 'webp', 1000, 100, 100);

  perform set_config('uvics.own_unbound_img', v_unbound_img::text, true);
  perform set_config('uvics.own_unbound_cert', v_unbound_cert::text, true);
  perform set_config('uvics.own_pending_a', v_pending_a::text, true);
  perform set_config('uvics.own_unbound_pub', v_unbound_pub::text, true);
  perform set_config('uvics.own_comp_img', v_comp_img::text, true);
  perform set_config('uvics.own_ach_img', v_ach_img::text, true);
  perform set_config('uvics.own_ach_cert', v_ach_cert::text, true);
  perform set_config('uvics.own_proj_img', v_proj_img::text, true);
end$$;

-- Admin A mengikat medianya ke competition, achievement (+ certificate), dan project
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000001'::uuid, 'session_id', '00000000-0000-4000-8000-000000000011'::uuid)::text, true);
set local role authenticated;
do $$
declare
  v_comp_a uuid;
  v_ach_a uuid;
  v_proj_a uuid;
begin
  v_comp_a := (public.create_competition(jsonb_build_object(
    'title', 'Comp Owner A', 'slug', 'comp-owner-a', 'organizer', 'UVICS',
    'poster', current_setting('uvics.own_comp_img')
  ))->>'id')::uuid;
  v_ach_a := (public.create_achievement(jsonb_build_object(
    'title', 'Ach Owner A', 'slug', 'ach-owner-a', 'competition_name', 'Comp', 'ranking', 'Juara 1', 'achievement_date', '2026-05-01',
    'cover_image', current_setting('uvics.own_ach_img'),
    'certificate_file', current_setting('uvics.own_ach_cert')
  ))->>'id')::uuid;
  v_proj_a := (public.create_project(jsonb_build_object(
    'title', 'Proj Owner A', 'slug', 'proj-owner-a', 'summary', 'Ringkasan',
    'cover_image', current_setting('uvics.own_proj_img')
  ))->>'id')::uuid;

  perform set_config('uvics.own_comp_a', v_comp_a::text, true);
  perform set_config('uvics.own_ach_a', v_ach_a::text, true);
  perform set_config('uvics.own_proj_a', v_proj_a::text, true);
end$$;
reset role;

-- Admin B: ditolak memasang upload belum terikat milik A, tetapi bisa mengedit konten yang mengirim ulang media terikat milik A
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000002'::uuid, 'session_id', '00000000-0000-4000-8000-000000000022'::uuid)::text, true);
set local role authenticated;
do $$
declare
  u_b uuid := '00000000-0000-4000-8000-000000000002';
  v_comp_b uuid;
  v_comp_a uuid := current_setting('uvics.own_comp_a')::uuid;
  v_ach_a uuid := current_setting('uvics.own_ach_a')::uuid;
  v_proj_a uuid := current_setting('uvics.own_proj_a')::uuid;
  v_unbound_img text := current_setting('uvics.own_unbound_img');
  v_unbound_cert text := current_setting('uvics.own_unbound_cert');
  v_comp_img text := current_setting('uvics.own_comp_img');
  v_ach_img text := current_setting('uvics.own_ach_img');
  v_ach_cert text := current_setting('uvics.own_ach_cert');
  v_proj_img text := current_setting('uvics.own_proj_img');
begin
  -- 1. Admin B tidak boleh memasang upload belum terikat milik Admin A (create & update, ketiga entitas + sertifikat)
  begin
    perform public.create_competition(jsonb_build_object(
      'title', 'Steal Comp', 'slug', 'steal-comp', 'organizer', 'UVICS', 'poster', v_unbound_img
    ));
    raise exception 'admin B bound unbound competition poster owned by admin A';
  exception when sqlstate '22023' then null; end;

  v_comp_b := (public.create_competition(jsonb_build_object(
    'title', 'Comp Owner B', 'slug', 'comp-owner-b', 'organizer', 'UVICS'
  ))->>'id')::uuid;
  perform set_config('uvics.own_comp_b', v_comp_b::text, true);

  begin
    perform public.update_competition(v_comp_b, jsonb_build_object('poster', v_unbound_img));
    raise exception 'admin B bound unbound poster via update_competition';
  exception when sqlstate '22023' then null; end;

  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Steal Ach Cover', 'slug', 'steal-ach-cover', 'competition_name', 'Comp', 'ranking', '1', 'achievement_date', '2026-05-02',
      'cover_image', v_unbound_img
    ));
    raise exception 'admin B bound unbound achievement cover owned by admin A';
  exception when sqlstate '22023' then null; end;

  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Steal Ach Cert', 'slug', 'steal-ach-cert', 'competition_name', 'Comp', 'ranking', '1', 'achievement_date', '2026-05-02',
      'certificate_file', v_unbound_cert
    ));
    raise exception 'admin B bound unbound achievement certificate owned by admin A';
  exception when sqlstate '22023' then null; end;

  begin
    perform public.create_project(jsonb_build_object(
      'title', 'Steal Proj', 'slug', 'steal-proj', 'summary', 'Ringkasan', 'cover_image', v_unbound_img
    ));
    raise exception 'admin B bound unbound project cover owned by admin A';
  exception when sqlstate '22023' then null; end;

  -- 2. Admin B dapat menyimpan edit konten yang mengirim ulang media terikat milik Admin A
  perform public.update_competition(v_comp_a, jsonb_build_object(
    'title', 'Comp Owner A Edited By B',
    'poster', v_comp_img
  ));
  perform public.update_achievement(v_ach_a, jsonb_build_object(
    'title', 'Ach Owner A Edited By B',
    'cover_image', v_ach_img,
    'certificate_file', v_ach_cert
  ));
  perform public.update_project(v_proj_a, jsonb_build_object(
    'title', 'Proj Owner A Edited By B',
    'cover_image', v_proj_img
  ));

  if not exists (select from public.audit_logs where action = 'COMPETITION_UPDATED' and entity_id = v_comp_a and actor_id = u_b)
     or not exists (select from public.audit_logs where action = 'ACHIEVEMENT_UPDATED' and entity_id = v_ach_a and actor_id = u_b)
     or not exists (select from public.audit_logs where action = 'PROJECT_UPDATED' and entity_id = v_proj_a and actor_id = u_b) then
    raise exception 'cross-admin content edit audit by admin B missing';
  end if;

  -- 3. Admin B tetap tidak boleh memasang media terikat milik record A ke record lain
  begin
    perform public.update_competition(v_comp_b, jsonb_build_object('poster', v_comp_img));
    raise exception 'admin B stole bound poster into another competition';
  exception when sqlstate '22023' then null; end;

  begin
    perform public.create_achievement(jsonb_build_object(
      'title', 'Steal Bound Cert', 'slug', 'steal-bound-cert', 'competition_name', 'Comp', 'ranking', '1', 'achievement_date', '2026-05-03',
      'certificate_file', v_ach_cert
    ));
    raise exception 'admin B stole bound certificate into another achievement';
  exception when sqlstate '22023' then null; end;

  -- 4. Client role authenticated tetap tidak boleh memanggil RPC service_role atau helper private secara langsung
  begin
    perform public.read_upload_intent(u_b, '00000000-0000-4000-8000-000000000022'::uuid, v_comp_img::uuid);
    raise exception 'authenticated executed read_upload_intent';
  exception when insufficient_privilege then null; end;
  begin
    perform public.begin_media_publication(u_b, '00000000-0000-4000-8000-000000000022'::uuid, v_comp_img::uuid, 'competition', v_comp_a);
    raise exception 'authenticated executed begin_media_publication';
  exception when insufficient_privilege then null; end;
  begin
    perform public.finish_media_publication(u_b, '00000000-0000-4000-8000-000000000022'::uuid, v_comp_img::uuid, 'x', 1);
    raise exception 'authenticated executed finish_media_publication';
  exception when insufficient_privilege then null; end;
  begin
    perform public.fail_media_publication(u_b, '00000000-0000-4000-8000-000000000022'::uuid, v_comp_img::uuid);
    raise exception 'authenticated executed fail_media_publication';
  exception when insufficient_privilege then null; end;
  begin
    perform private.validate_content_media(v_comp_img, 'image', array['poster'], 'competition', v_comp_a);
    raise exception 'authenticated executed private.validate_content_media';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- Jalur service_role: publikasi & baca media lintas admin untuk intent terikat, tolak intent belum terikat & aktor tak berizin
set local role service_role;
do $$
declare
  u_b uuid := '00000000-0000-4000-8000-000000000002';
  s_b uuid := '00000000-0000-4000-8000-000000000022';
  s_b_exp uuid := '00000000-0000-4000-8000-000000000023';
  u_non_admin uuid := '00000000-0000-4000-8000-000000000003';
  s_non_admin uuid := '00000000-0000-4000-8000-000000000033';
  u_inactive uuid := '00000000-0000-4000-8000-000000000004';
  s_inactive uuid := '00000000-0000-4000-8000-000000000044';
  v_unbound_img uuid := current_setting('uvics.own_unbound_img')::uuid;
  v_pending_a uuid := current_setting('uvics.own_pending_a')::uuid;
  v_unbound_pub uuid := current_setting('uvics.own_unbound_pub')::uuid;
  v_comp_img uuid := current_setting('uvics.own_comp_img')::uuid;
  v_ach_img uuid := current_setting('uvics.own_ach_img')::uuid;
  v_ach_cert uuid := current_setting('uvics.own_ach_cert')::uuid;
  v_comp_a uuid := current_setting('uvics.own_comp_a')::uuid;
  v_comp_b uuid := current_setting('uvics.own_comp_b')::uuid;
  v_ach_a uuid := current_setting('uvics.own_ach_a')::uuid;
  v_res jsonb;
  v_pair record;
begin
  -- Admin B ditolak mengakses/mempublikasikan/melengkapi intent belum terikat milik Admin A
  begin
    perform public.read_upload_intent(u_b, s_b, v_unbound_img);
    raise exception 'admin B read unbound intent owned by admin A';
  exception when no_data_found then null; end;
  begin
    perform public.begin_media_publication(u_b, s_b, v_unbound_img, 'competition', v_comp_b);
    raise exception 'admin B began publication of unbound intent owned by admin A';
  exception when no_data_found then null; end;
  begin
    perform public.finish_media_publication(u_b, s_b, v_unbound_img, 'stolen-pub', 1);
    raise exception 'admin B finished publication of unbound intent owned by admin A';
  exception when no_data_found then null; end;
  begin
    perform public.complete_upload_intent(u_b, s_b, v_pending_a, 'stolen-pending', 1, 'png', 1000, 100, 100);
    raise exception 'admin B completed pending upload owned by admin A';
  exception when no_data_found then null; end;
  perform public.fail_media_publication(u_b, s_b, v_unbound_pub);

  -- Admin B dapat membaca intent terikat (termasuk sertifikat terikat) dan mempublikasikan gambar terikat
  v_res := public.read_upload_intent(u_b, s_b, v_comp_img);
  if v_res->>'id' is distinct from v_comp_img::text or v_res->>'reference_id' is distinct from v_comp_a::text then
    raise exception 'admin B read_upload_intent on bound competition image mismatch: %', v_res;
  end if;
  v_res := public.read_upload_intent(u_b, s_b, v_ach_cert);
  if v_res->>'id' is distinct from v_ach_cert::text then
    raise exception 'admin B read_upload_intent on bound certificate failed';
  end if;

  -- Sertifikat terikat tetap tidak eligible dipublikasikan; referensi salah ditolak Reference conflict
  begin
    perform public.begin_media_publication(u_b, s_b, v_ach_cert, 'achievement_certificate', v_ach_a);
    raise exception 'bound certificate became eligible for publication';
  exception when raise_exception then
    if sqlerrm <> 'Publication not eligible' then raise; end if;
  end;
  begin
    perform public.begin_media_publication(u_b, s_b, v_comp_img, 'competition', v_comp_b);
    raise exception 'admin B published bound image for wrong reference_id';
  exception when raise_exception then
    if sqlerrm <> 'Reference conflict' then raise; end if;
  end;
  begin
    perform public.begin_media_publication(u_b, s_b, v_comp_img, 'project', v_comp_a);
    raise exception 'admin B published bound image for wrong reference_type';
  exception when raise_exception then
    if sqlerrm <> 'Reference conflict' then raise; end if;
  end;

  -- Siklus penuh oleh Admin B: begin -> fail -> retry begin -> finish -> idempotent
  v_res := public.begin_media_publication(u_b, s_b, v_comp_img, 'competition', v_comp_a);
  if v_res->>'publication_status' is distinct from 'PUBLISHING' then
    raise exception 'admin B begin_media_publication did not set PUBLISHING: %', v_res;
  end if;
  perform public.fail_media_publication(u_b, s_b, v_comp_img);
  v_res := public.read_upload_intent(u_b, s_b, v_comp_img);
  if v_res->>'publication_status' is distinct from 'FAILED' then
    raise exception 'admin B fail_media_publication did not transition bound intent to FAILED: %', v_res;
  end if;
  v_res := public.begin_media_publication(u_b, s_b, v_comp_img, 'competition', v_comp_a);
  if v_res->>'publication_status' is distinct from 'PUBLISHING' then
    raise exception 'admin B retry begin_media_publication failed: %', v_res;
  end if;
  v_res := public.finish_media_publication(u_b, s_b, v_comp_img, 'cross-admin-pub-asset', 1);
  if v_res->>'publication_status' is distinct from 'PUBLIC' then
    raise exception 'admin B finish_media_publication failed: %', v_res;
  end if;
  perform public.begin_media_publication(u_b, s_b, v_comp_img, 'competition', v_comp_a);
  perform public.finish_media_publication(u_b, s_b, v_comp_img, 'cross-admin-pub-asset', 1);

  -- Non-admin, admin nonaktif, dan sesi kedaluwarsa ditolak 42501 sebelum cek eksistensi intent
  for v_pair in select * from (values
    (u_non_admin, s_non_admin),
    (u_inactive, s_inactive),
    (u_b, s_b_exp)
  ) t(actor, sess) loop
    begin
      perform public.read_upload_intent(v_pair.actor, v_pair.sess, v_ach_img);
      raise exception 'unauthorized actor % read bound intent', v_pair.actor;
    exception when insufficient_privilege then null; end;
    begin
      perform public.begin_media_publication(v_pair.actor, v_pair.sess, v_ach_img, 'achievement', v_ach_a);
      raise exception 'unauthorized actor % began bound publication', v_pair.actor;
    exception when insufficient_privilege then null; end;
    begin
      perform public.begin_media_publication(v_pair.actor, v_pair.sess, gen_random_uuid(), 'achievement', v_ach_a);
      raise exception 'unauthorized actor % bypassed session check on missing intent', v_pair.actor;
    exception when insufficient_privilege then null; end;
    begin
      perform public.finish_media_publication(v_pair.actor, v_pair.sess, gen_random_uuid(), 'x', 1);
      raise exception 'unauthorized actor % bypassed finish session check', v_pair.actor;
    exception when insufficient_privilege then null; end;
    begin
      perform public.fail_media_publication(v_pair.actor, v_pair.sess, v_ach_img);
      raise exception 'unauthorized actor % called fail_media_publication', v_pair.actor;
    exception when insufficient_privilege then null; end;
  end loop;

  -- service_role tetap tidak bisa memanggil helper private.validate_content_media
  begin
    perform private.validate_content_media(v_comp_img::text, 'image', array['poster'], 'competition', v_comp_a);
    raise exception 'service_role executed private.validate_content_media';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

-- Verifikasi akhir state upload_intents & audit lintas admin sebagai superuser
do $$
declare
  u_a uuid := '00000000-0000-4000-8000-000000000001';
  u_b uuid := '00000000-0000-4000-8000-000000000002';
  s_b uuid := '00000000-0000-4000-8000-000000000022';
  v_unbound_img uuid := current_setting('uvics.own_unbound_img')::uuid;
  v_unbound_pub uuid := current_setting('uvics.own_unbound_pub')::uuid;
  v_comp_img uuid := current_setting('uvics.own_comp_img')::uuid;
  v_comp_a uuid := current_setting('uvics.own_comp_a')::uuid;
  v_audit public.audit_logs;
begin
  if (select reference_id from private.upload_intents where id = v_unbound_img) is not null
     or (select publication_status from private.upload_intents where id = v_unbound_img) is distinct from 'PRIVATE' then
    raise exception 'unbound intent owned by admin A was altered';
  end if;
  if (select publication_status from private.upload_intents where id = v_unbound_pub) is distinct from 'PUBLISHING' then
    raise exception 'fail_media_publication by admin B altered unbound PUBLISHING intent owned by admin A';
  end if;
  if (select owner_id from private.upload_intents where id = v_comp_img) is distinct from u_a
     or (select publication_status from private.upload_intents where id = v_comp_img) is distinct from 'PUBLIC' then
    raise exception 'bound intent published by admin B state mismatch';
  end if;
  select * into strict v_audit from public.audit_logs where action = 'MEDIA_PUBLISHED' and entity_id = v_comp_img;
  if v_audit.actor_id is distinct from u_b
     or v_audit.session_id is distinct from s_b
     or v_audit.new_values is distinct from jsonb_build_object('reference_type', 'competition', 'reference_id', v_comp_a) then
    raise exception 'MEDIA_PUBLISHED cross-admin audit mismatch: %', to_jsonb(v_audit);
  end if;
end$$;

-- Non-admin authenticated & anon ditolak di semua jalur mutasi konten dan media
select set_config('request.jwt.claims', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000003'::uuid, 'session_id', '00000000-0000-4000-8000-000000000033'::uuid)::text, true);
set local role authenticated;
do $$
begin
  begin
    perform public.update_competition(current_setting('uvics.own_comp_a')::uuid, jsonb_build_object('title', 'NonAdmin', 'poster', current_setting('uvics.own_comp_img')));
    raise exception 'non-admin authenticated updated competition with bound media';
  exception when insufficient_privilege then null; end;
end$$;
reset role;

set local role anon;
do $$
declare
  u_a uuid := '00000000-0000-4000-8000-000000000001';
  s_a uuid := '00000000-0000-4000-8000-000000000011';
  v_comp_img uuid := current_setting('uvics.own_comp_img')::uuid;
  v_comp_a uuid := current_setting('uvics.own_comp_a')::uuid;
begin
  begin
    perform public.read_upload_intent(u_a, s_a, v_comp_img);
    raise exception 'anon executed read_upload_intent';
  exception when insufficient_privilege then null; end;
  begin
    perform public.begin_media_publication(u_a, s_a, v_comp_img, 'competition', v_comp_a);
    raise exception 'anon executed begin_media_publication';
  exception when insufficient_privilege then null; end;
  begin
    perform public.finish_media_publication(u_a, s_a, v_comp_img, 'x', 1);
    raise exception 'anon executed finish_media_publication';
  exception when insufficient_privilege then null; end;
  begin
    perform public.fail_media_publication(u_a, s_a, v_comp_img);
    raise exception 'anon executed fail_media_publication';
  exception when insufficient_privilege then null; end;
  begin
    perform private.validate_content_media(v_comp_img::text, 'image', array['poster'], 'competition', v_comp_a);
    raise exception 'anon executed private.validate_content_media';
  exception when insufficient_privilege then null; end;
  begin
    perform public.update_competition(v_comp_a, jsonb_build_object('title', 'Anon', 'poster', v_comp_img::text));
    raise exception 'anon executed update_competition';
  exception when insufficient_privilege then null; end;
end$$;
reset role;
rollback;
