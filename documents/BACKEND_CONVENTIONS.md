# Backend foundation — kontrak issue #7

Kontrak integrasi bagi frontend, membership/organisasi, dan CMS. Gunakan bersama [runbook operasional](BACKEND_OPERATIONS.md) untuk setup, migration, provisioning, dan pengujian.

## Batas modul dan route

- Next.js App Router + Supabase PostgreSQL/Auth/SDK, SQL migrations; tanpa ORM/backend/Redis tambahan.
- Hanya admin memiliki akun. `/join` dan `/register` merupakan recruitment, bukan signup Auth.
- `/admin/login` dan `/admin/dashboard` kanonis. `/admin`, `/dashboard`, `/dashboard/settings` menuju dashboard terlindungi; `/login` menuju login admin. Tidak membangun settings/reset password email.
- Root layout menyimpan font/provider; shell navigasi publik pada route group publik. Login terpisah dari layout admin terlindungi. URL publik dipertahankan.
- Guard page/layout membantu navigasi. Setiap action/handler/query privat memeriksa identitas terbaru dan izin database; jangan mengandalkan layout atau Proxy saja.
- Server Action untuk form internal, Route Handler untuk HTTP media. Fungsi domain sederhana memanggil SDK/RPC; hindari framework repository/controller generik.

## Kontrak data

Tabel/kolom `snake_case`; PK bisnis UUID `gen_random_uuid()`, TypeScript/API `string`. `admins.id` adalah UUID yang sama dengan Auth user. Mock konsumen yang masih memakai ID angka harus dimigrasikan ke string UUID ketika integrasi. NIM/slug/nomor pendaftaran bukan PK.

Kejadian: `timestamptz`, dikirim ISO 8601 UTC (`Z`). Tanggal kalender: `date`, dikirim `YYYY-MM-DD`. Status uppercase per domain, dengan constraint SQL. Soft delete dipilih per entitas; FK/histori tidak dihapus cascade secara massal. Index mengikuti query nyata.

Pagination: `page=1`, `page_size=20`, maksimum 100, bilangan bulat positif; invalid → 422, bukan clamp. Output `{ items, pagination: { page, page_size, total_items, total_pages } }`. Order stabil `created_at DESC, id DESC` kecuali domain menetapkan order lain dengan tie-breaker ID. Slug lowercase kebab-case, uniqueness di SQL; collision → conflict.

DTO publik menggunakan projection field eksplisit dan filter publikasi. Jangan mengirim row mentah, draft, NIM, email/telepon pribadi, jawaban recruitment, atau catatan admin ke publik.

## Validasi dan error

Zod memvalidasi input server; client validation hanya feedback. Password tidak dinormalisasi. Allowlist field tulis, sort, dan filter.

Hasil operasi: `{ ok: true, data }` atau `{ ok: false, error: { code, message, field_errors?, request_id? } }`. Login sukses boleh redirect. HTTP: `VALIDATION_ERROR` 422, `UNAUTHENTICATED`/`INVALID_CREDENTIALS` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT` 409, `RATE_LIMITED` 429 + Retry-After, `SERVICE_UNAVAILABLE` 503, `INTERNAL_ERROR` 500. Server Actions memakai kode yang sama; tidak menjanjikan status HTTP identik. Jangan menangkap redirect/notFound sebagai error biasa atau membocorkan error provider.

## Auth, database, dan audit

SSR Supabase memakai cookie per request. Masa admin maksimal satu jam absolut dari `auth.sessions.created_at`; refresh tidak memperpanjangnya. Predicate database tanpa argumen memeriksa `auth.uid()`, claim `session_id`, admin aktif, row sesi, dan rentang waktu server. Predicate yang sama wajib dipakai pada RLS/RPC privat dan DAL. Logout memakai `scope: 'local'`; sesi lain tetap sah. Error izin/database fail closed.

Public signup dan anonymous sign-in harus OFF; email/password ON, single-session OFF. Provisioning lewat script operator Auth Admin API (`email_confirm: true`) lalu profil admin, tanpa SMTP. Tidak menulis ke tabel Auth. Admin existing tidak dipromosikan/reset otomatis.

Migration membawa grants, RLS, constraint, index, dan fungsi. Cabut EXECUTE PUBLIC, gunakan nama schema eksplisit dan search_path aman untuk security definer. Service client hanya untuk operasi khusus; query umum melalui sesi pengguna. Generated types diperbarui dari schema.

Audit persisten berasal dari sesi/context server terverifikasi, payload allowlist tanpa password/token/PII. Mutation + audit satu transaksi SQL. Tidak ada generic audit-write RPC untuk client. Login belum dianggap berhasil bila audit gagal; sesi yang baru dibuat dikompensasi dengan logout.

`listAuditLogs` membaca log lewat sesi admin dan RLS. Dari payload perubahan, proyeksi hanya mengambil nama field melalui `changed_fields:new_values->changed_fields`. Nilai lengkap `old_values` dan `new_values` tidak dipilih sambil menunggu keputusan #106. Filter `action` dan `entity_type` divalidasi berdasarkan format. Tanggal `from` dan `to` inklusif dalam WITA.

## Rate limit dan request

RPC PostgreSQL atomik fixed window, DB clock: login 5/15 menit per email+IP **dan** 30/15 menit per IP; signature 10/menit/admin; complete 30/menit/admin. Key server dipseudonimkan, counter privat. RPC selesai sebelum Auth/business sehingga gagal credential tetap dihitung. Fixed window memungkinkan burst di batas dua window. Kegagalan limiter → 503; quota → 429. Proteksi Auth bawaan tetap melindungi endpoint Auth langsung. CDN gambar tidak memanggil limiter.

Origin mutasi harus sama persis dengan `APP_ORIGIN`, termasuk port. Missing/null/asing/subdomain ditolak. Jangan mengambil origin dari Host client. Media menerima POST JSON, tanpa credentialed CORS lintas origin. Cookie Secure pada HTTPS, SameSite=Lax, Path=/, host-only; response privat/auth tidak masuk shared cache.

## Media

`POST /api/admin/media/signature` membuat intent milik admin sebelum mengeluarkan signature allowlist. `POST /api/admin/media/complete` menerima identitas hasil minimum dan memverifikasi metadata Cloudinary, owner, sesi, expiry, serta completion atomik. Client tidak memilih public ID, overwrite, preset, atau akses.

Kategori: profile ≤2 MiB JPEG/PNG/WebP; poster/thumbnail/gallery ≤5 MiB JPEG/PNG/WebP; certificate ≤10 MiB PDF atau ≤5 MiB gambar; document ≤10 MiB PDF. Profile internal, certificate, dan document default privat. Poster/thumbnail/gallery hanya dipublikasikan setelah izin publikasi konten domain; upload sendiri tidak memberi izin publikasi.

Semua pending memakai `authenticated` dan ACL token-only sehingga signed delivery URL respons upload tetap ditolak CDN. Download privat melalui server yang memeriksa admin/owner. Completion idempotent untuk identitas identik; konflik berbeda ditolak. Publikasi server membuat salinan baru dengan ID deterministik tanpa overwrite, lalu mencatat status rekonsiliasi; original tetap terlindungi dan menutup slot replay. Signature provider tidak sekali pakai dan tidak mengikat file/resource_type. Cleanup baru membebaskan slot setelah issued_at + 65 menit, berdasarkan manifest/intent dan asset ID, bukan prefix global. Dokumen privat tidak pernah fallback publik/optimizer publik.

Delivery publik memakai resize + `q_auto,f_auto` dan loader `next/image`, dimensions/sizes. Target transfer avatar 50 KB, thumbnail 150 KB, detail 300 KB (desimal; bukan batas upload). Lazy di bawah layar, gambar utama segera dimuat. Modul domain bertanggung jawab publikasi, pencabutan, dan referensi; foundation bukan seluruh CMS/galeri.

## Operasional

Satu project Supabase dan cloud Cloudinary hingga production. Tidak reset database bersama. Fixture sintetis dicatat per ID/run, dengan cleanup terarah; setelah go-live hentikan tes mutasi rutin terhadap layanan live. `.env.local` dan manifest test tidak masuk Git. Script di luar Next.js memakai `@next/env`; jangan menganggap CLI otomatis membaca `.env.local`.

Migration hanya pada langkah operator/release, tidak saat build/request. PR/review/deployment terpisah dari bukti lokal. Tidak menambah SMTP, Tiptap, domain CRUD, atau fitur masa depan di issue #7.

## Contoh integrasi

```ts
const client = await serverClient(); // lib/supabase/server.ts
const admin = await requireAdmin(client); // lib/auth/admin.ts
const { data, error } = await client.from('admins').select('id,name').eq('id', admin.id).single();
if (error) databaseError(error);
```

`paginationSchema` di `lib/backend/validation.ts` menerima query mentah. Range inklusif adalah `(page-1)*page_size` sampai `page*page_size-1`; order `created_at DESC,id DESC`. `paginationMeta()` membentuk metadata. Contoh kontrak CMS berikut **sintetis, bukan endpoint CMS #7**:

```json
{"ok":true,"data":{"items":[{"id":"00000000-0000-4000-8000-000000000001","slug":"contoh-sintetis","title":"Contoh sintetis","status":"PUBLISHED","poster_url":"https://res.cloudinary.com/example/image/upload/c_limit,w_600,q_auto,f_auto/v1/uvics/published/00000000-0000-4000-8000-000000000002.png","published_at":"2026-09-22T00:00:00Z"}],"pagination":{"page":1,"page_size":20,"total_items":1,"total_pages":1}}}
```

POST signature `{category:'poster',kind:'image'}`, lalu kirim file bersama seluruh `params`, `api_key`, `signature` ke `upload_url`. POST complete `{intent_id,asset_id,version}` menghasilkan DTO PRIVATE dengan `download_url` relatif. Jangan menyimpan `secure_url` provider sebagai URL publik. Publikasi hanya melalui `publishMedia` internal setelah izin domain; tidak ada endpoint publish umum.

`CloudinaryImage` menerima `asset` PUBLIC, width, height, sizes, alt, dan priority opsional. Simpan asset/public ID, resource/delivery type, version, format, ukuran/dimensi, serta referensi; jangan hanya URL. Recovery dan ACL dijelaskan di [runbook](BACKEND_OPERATIONS.md).

Mutasi domain+audit dilakukan dalam **satu fungsi SQL**: periksa `private.has_active_admin_session()`, validasi state, UPDATE/INSERT, panggil `private.write_audit(auth.uid(),...)` dengan payload allowlist, return DTO. Cabut EXECUTE PUBLIC; audit bukan generic client RPC. Contoh runtime ada di `record_admin_login`/`complete_upload_intent`; rollback bersama dibuktikan `tests/db/foundation.sql`.

`admins.password` pada contoh PRD dipetakan ke Supabase Auth, **bukan kolom aplikasi**. Migration fondasi milik #7, modul domain menambah migration sendiri. Frontend boleh mengganti UI minimum dengan kontrak route/auth yang sama; koordinasikan perubahan layout bersama #1/#6. Dokumen ini tidak menyatakan tim lain sudah mengintegrasikan/mereviewnya.

## Kontrak integrasi Sprint 2 — issue #31

Ownership: Jordan memegang security, RLS, grants, dan audit melalui migration additive. Andi memegang runtime membership/organization/registration (#29), Jofan memegang runtime CMS (#30). Kontrak ini tidak membangun CRUD domain.

**Authorization.** Satu guard: `requireAdmin(client)` di `lib/auth/admin.ts`, dengan `serverClient()` per request, dan `requirePageAdmin()` hanya untuk navigasi page. Setiap Server Action/Route Handler privat memanggilnya; RPC/RLS memeriksa ulang `private.has_active_admin_session()`. Entry point privat saat ini: `app/admin/actions.ts` (login/logout), `app/api/admin/media/*`, `app/admin/(protected)/*`. Service client hanya untuk limiter pra-login (`lib/backend/rate-limit.ts`) dan media (`lib/media/service.ts`, `lib/media/publication.ts`) setelah `requireAdmin`; tidak ada fallback service-role untuk denial.

**Mutation.** Urutan: `requireAdmin` → validasi Zod (`unknown`, field allowlist) → satu RPC SQL yang memeriksa sesi, state terkini (`for update`/update bersyarat), lalu mutation + audit → DTO aman. SDK write lalu SDK insert audit **bukan** transaksi. ID tidak ditemukan → `raise no_data_found` (P0002 → `NOT_FOUND`), bukan sukses. Invalidasi cache setelah RPC sukses. Contoh: `public.publish_page`/`publish_program`; rollback saat audit gagal dibuktikan `tests/db/security.sql`.

**Audit writer** (EXECUTE dicabut dari semua role client):

- RPC sesi pengguna: `private.write_audit(auth.uid(), action, entity_type, entity_id, old, new)`. Session diambil dari JWT; actor selain `auth.uid()` ditolak.
- Service RPC (media): `private.write_audit(p_actor, p_session, ...)`. Writer memvalidasi ulang `admin_session_is_active`. Login tetap memakai `record_admin_login` yang idempotent per sesi.
- Payload allowlist per action, tanpa raw row/PII/secret:

| Action | entity | old/new |
| --- | --- | --- |
| `ADMIN_LOGIN` | admin | — |
| `MEDIA_COMPLETED` | upload_intent | `category`, `kind` |
| `MEDIA_PUBLISHED` | upload_intent | `reference_type`, `reference_id` |
| `PAGE_PUBLISHED` / `PROGRAM_PUBLISHED` | page / program | `status` |
| `REGISTRATION_REVIEWED` (#29) | registration | `status`; new juga `notes_changed` (isi catatan tidak diaudit) |
| `APPLICANT_CONVERTED` (#29) | registration | new: `member_id`, `organization_period_id`, `department_id`, `position_id` |
| `PAGE_CREATED` / `PROGRAM_CREATED` (#30, #76) | page / program | new: `title`/`name`, `slug`. Program yang dibuat dengan pengelola juga mencatat `changed_fields: ["department_id"]`. |
| `PAGE_UPDATED` / `PROGRAM_UPDATED` (#30) | page / program | `title`/`name`, `slug`; new juga `changed_fields` (nama kolom yang berubah, urut abjad, tanpa nilai) |
| `PAGE_ARCHIVED` / `PROGRAM_ARCHIVED` (#30) | page / program | `status` |
| `SETTING_UPDATED` (#30) | website_settings, `entity_id = null` | `key`; nilai hanya untuk flag publik boolean |
| `COMPETITION_CREATED` / `ACHIEVEMENT_CREATED` / `PROJECT_CREATED` (#55, #115) | competition / achievement / project | new: `title`, `slug`; competition juga `registration_url`, `guidebook_url`; project juga `project_url`, `repository_url`. Bila field D40 diset saat create (`category`, `featured = true`, atau `project_id`), `new` juga memuat `changed_fields` (nama kolom urut abjad). Tanpa data member dan sertifikat |
| `COMPETITION_UPDATED` / `ACHIEVEMENT_UPDATED` / `PROJECT_UPDATED` (#55) | competition / achievement / project | old dan new: kunci yang sama dengan `*_CREATED`; new juga `changed_fields` (nama kolom yang berubah, urut abjad, tanpa nilai; `members` dan `certificate_file` hanya sebagai nama, tanpa data member atau sertifikat). Update tanpa perubahan tidak diaudit |
| `COMPETITION_PUBLISHED` / `ACHIEVEMENT_PUBLISHED` / `PROJECT_PUBLISHED` (#55) | competition / achievement / project | old dan new: `publication_status` |
| `COMPETITION_ARCHIVED` / `ACHIEVEMENT_ARCHIVED` / `PROJECT_ARCHIVED` (#89) | competition / achievement / project | old dan new: `publication_status` |
| `COMPETITION_DELETED` / `ACHIEVEMENT_DELETED` / `PROJECT_DELETED` (#55) | competition / achievement / project | old: `title`, `slug`; new kosong |
| `ORGANIZATION_PERIOD_CREATED` (#75) | organization_period | new: `name`, `start_date`, `end_date`, `status` |
| `ORGANIZATION_PERIOD_UPDATED` (#75) | organization_period | `name`, `start_date`, `end_date`; new juga `changed_fields` (urut abjad) |
| `ORGANIZATION_PERIOD_ACTIVATED` / `ORGANIZATION_PERIOD_ENDED` (#75) | organization_period | `status` |
| `ORGANIZATION_PERIOD_DELETED` (#75) | organization_period | old: `name`, `status` |
| `DEPARTMENT_CREATED` (#75) | department | new: `name`, `slug`, `display_order`, `active` (isi `description` tidak diaudit) |
| `DEPARTMENT_UPDATED` (#75) | department | `name`, `slug`, `display_order`, `active`; new juga `changed_fields` (urut abjad; isi `description` tidak diaudit) |
| `DEPARTMENT_DELETED` (#75) | department | old: `name`, `slug`, `active` |
| `POSITION_CREATED` (#75) | position | new: `name`, `level`, `display_order`, `active` (isi `description` tidak diaudit) |
| `POSITION_UPDATED` (#75) | position | `name`, `level`, `display_order`, `active`; new juga `changed_fields` (urut abjad; isi `description` tidak diaudit) |
| `POSITION_DELETED` (#75) | position | old: `name`, `level`, `active` |
| `MEMBERSHIP_HISTORY_CREATED` (#75) | membership_history | new: `member_id`, `organization_period_id`, `department_id`, `position_id`, `start_date`, `end_date` (isi `notes` tidak diaudit) |
| `MEMBERSHIP_HISTORY_ENDED` (#75) | membership_history | `end_date`; new juga `notes_changed` (isi `notes` tidak diaudit) |
| `POST_CREATED` (#77) | post | new: `title`, `slug` |
| `POST_UPDATED` (#77) | post | old dan new: `title`, `slug`; new juga `changed_fields` (nama kolom berubah, urut abjad, tanpa nilai). Update tanpa perubahan tidak diaudit |
| `POST_PUBLISHED` / `POST_ARCHIVED` (#77) | post | old dan new: `status` |
| `EVENT_CREATED` (#77) | event | new: `title`, `slug`, `registration_url` |
| `EVENT_UPDATED` (#77) | event | old dan new: `title`, `slug`, `registration_url`; new juga `changed_fields` (nama kolom berubah, urut abjad, tanpa nilai). Update tanpa perubahan tidak diaudit |
| `EVENT_PUBLISHED` / `EVENT_ARCHIVED` (#77) | event | old dan new: `publication_status` |

**Direct DML.** `authenticated` dan `service_role` hanya memiliki SELECT pada tabel domain: CMS (`pages`, `programs`, `website_settings`), organisasi/membership (`registrations`, `members`, `membership_histories`, `departments`, `positions`, `organization_periods`), content #36 (`competitions`, `achievements`, `achievement_members`, `achievement_certificates`, `projects`, `project_members`), serta berita dan event #77 (`posts`, `events`). `service_role` melewati RLS, sehingga DML langsung berarti mutation tanpa audit (D13). Admin membaca lewat policy SELECT `active_admin_read`; tidak ada policy write yang tersisa, sehingga grant baru tidak diam-diam membuka bypass. Tersedia: `publish_page`, `publish_program`, RPC runtime CMS #30 (lihat bagian Runtime CMS #30), RPC review/konversi/soft-delete #29/#54, mutasi admin ter-audit untuk content #55 & #89 (`create_*`, `update_*`, `publish_*`, `archive_*`, `delete_*` untuk `competition`, `achievement`, `project`, serta view/RPC detail admin; konten `ARCHIVED` dapat diterbitkan ulang lewat `publish_*` mengikuti `pages` dan `programs`), RPC mutasi admin organisasi #75 (lihat bagian Mutasi admin organisasi #75), dan mutasi admin ter-audit untuk berita & event #77 (`create_*`, `update_*`, `publish_*`, `archive_*` untuk `post` dan `event`). Belum tersedia dan tetap tertutup sampai owner menambah RPC ter-audit: CRUD member/alumni penuh. Sampai saat itu, operator mengisi data lewat seeder/`psql` sebagai owner database, bukan service client. Supabase hosted memberi ALL pada objek baru di `public` ke `anon`, `authenticated`, dan `service_role` (default privileges), jadi migration mencabut dari `public, anon, authenticated, service_role` lalu grant eksplisit. `tests/db/bootstrap.sql` meniru default privileges ini; `tests/db/security.sql` menolak grant tulis apa pun di `public` (kecuali DML provisioning `service_role` pada `admins`) dan EXECUTE `anon` di luar `read_public_settings()`, `read_public_program_departments()`, `read_public_achievement_projects()`, `read_public_organization()`, dan `read_public_organization_structure(uuid)`.

**DTO dan privasi.** `lib/backend/dto.ts`:

- `toPublicMember()` hanya mengeluarkan `name`, `photo` (`PublicImage` PUBLIC, selain itu `null`), `position`, dan `department`. Definisi ini tidak mengaktifkan direktori dan tidak menganggap `public_profile` sebagai consent; akses publik database member/alumni/registration tetap ditutup (D02).
- Data organisasi publik (D25, #48) hanya lewat dua RPC `security definer` yang EXECUTE-nya hanya untuk `anon` dan `authenticated`; tabelnya tetap tanpa grant `anon`. `rpc('read_public_organization')` mengembalikan `{ departments, positions, periods }`: departemen aktif (`id, slug, name, description`), posisi aktif (`id, name, level`), dan periode `ACTIVE`/`ENDED` (`id, name, start_date, end_date, status`), masing-masing urut `display_order` (periode: `start_date` terbaru dulu). `rpc('read_public_organization_structure', { p_period_id })` mengembalikan array pengurus periode `ACTIVE`/`ENDED` berbentuk input `toPublicMember()` (`full_name, position_name, department_name`) ditambah `position_level`; periode `UPCOMING`, tidak dikenal, atau `null` menghasilkan `[]`. Pengurus hanya tampil bila `public_profile = true` dan `deleted_at is null`. Struktur periode `ACTIVE` hanya memuat penempatan yang belum berakhir (`end_date` kosong atau tidak sebelum hari ini WITA); periode `ENDED` memuat semua penempatan sebagai histori. `photo` belum dikirim sampai bentuk referensi media member ditetapkan, sehingga `toPublicMember()` menghasilkan `photo: null`. Nama departemen/posisi yang kini nonaktif tetap tampil di struktur periode lampau.
- Settings publik hanya lewat `rpc('read_public_settings')` + `toPublicSettings()`. Allowlist: branding (`organization_name`, `website_title`, `logo`, `favicon`, `footer_text`), kontak resmi organisasi (`email`, `phone`, `address`, `instagram_url`, `linkedin_url`, `github_url`, `youtube_url`), SEO (`default_meta_title`, `default_meta_description`), serta flag boolean `registration_open` dan `maintenance_mode`. Unknown key, `updated_by`, dan nilai malformed tidak keluar; validasi per key ditegakkan di reader SQL (aman untuk pemanggil Data API langsung) sebagai subset konservatif dari DTO: URL sosial tanpa port dengan host ASCII bertld huruf dan tanpa label `xn--` (punycode), email memakai regex Zod yang sama, teks wajib memuat karakter alfanumerik. Ubah keduanya bersamaan. `logo`/`favicon` hanya path statis same-origin (`/dir/file.png`) atau salinan Cloudinary `uvics/published/<uuid>`; aset pending/authenticated dan protokol lain ditolak. `phone` publik wajib tersimpan ternormalisasi `+digit`. Consumer menafsirkan `registration_open !== true` sebagai tertutup.
- Proyeksi list registration admin (diselaraskan nama kolom kanonis): `id, full_name, nim, study_program, batch, preferred_department, status, submitted_at`. Jawaban, kontak, catatan, dan dokumen hanya pada operasi detail berizin.

**Validasi** (`lib/backend/validation.ts`): `emailSchema`, `phoneSchema`, `httpUrlSchema` (HTTP/S tanpa credential), `datetimeSchema` (offset wajib → UTC `Z`), `paginationSchema`, `slugSchema`, `calendarDateSchema` (`YYYY-MM-DD`, rollover seperti 2026-02-30 ditolak). UUID memakai `z.uuid()`. Enum memakai `z.enum` dengan nilai kanonis domain. Telepon: spasi/hyphen dibuang, `08…` → `+628…`, selain itu wajib `+kodenegara`; panjang dihitung dari digit setelah normalisasi tanpa `+`, 8–15 digit (`PHONE_MIN_DIGITS`/`PHONE_MAX_DIGITS`), sama dengan constraint SQL `registrations.phone`/`members.phone` (D04). Kesetaraan batas diuji di `tests/db/security.sql`; ubah keduanya bersamaan.

**Error.** Reuse `AppError`, `toFailure`, `httpFailure`, `databaseError`: `42501` → FORBIDDEN, `23001`/`23503`/`23505`/`P0001` → CONFLICT, `23514` → VALIDATION_ERROR, `P0002` → NOT_FOUND, lainnya → SERVICE_UNAVAILABLE tanpa detail SQL/provider. Pemetaan `fieldErrors` dari RPC memakai SQLSTATE dan `hint` yang sama persis dengan penanda stabil di `DB_ERROR_HINT` (#110), sedangkan pencocokan teks `message` atau `details` dilarang kecuali untuk nama constraint.

**Types.** Urutan: migration → `npm run test:db` → `npm run db:types` → `npm run typecheck`, dari schema yang sama. Jangan menulis types manual untuk RPC/tabel baru.

**Matrix RLS/grants.** Status pada branch ini:

| Tabel | Anon / non-admin | Active admin | Tulis |
| --- | --- | --- | --- |
| pages | SELECT row `PUBLISHED` | SELECT semua | RPC create/update/publish/archive ter-audit (#30) |
| programs | SELECT sepuluh kolom lama pada baris `PUBLISHED`. RPC publik memetakan ID program ke slug/nama departemen aktif. | `read_admin_programs` memeriksa sesi dan menyertakan FK pada semua status. | RPC create/update/publish/archive ter-audit (#30, #76) |
| website_settings | Hanya `read_public_settings()` | SELECT raw | RPC `update_website_settings` ter-audit (#30) |
| registrations, members | Tanpa grant anon; non-admin 0 baris (D02). Struktur pengurus publik hanya lewat `read_public_organization_structure` (D25) | SELECT `active_admin_read` (`members`: `deleted_at is null`) | RPC ter-audit #28/#29/#54; CRUD member/alumni menyusul |
| membership_histories | Tanpa grant anon; non-admin 0 baris (D02). Struktur pengurus publik hanya lewat `read_public_organization_structure` (D25) | SELECT `active_admin_read` | RPC assign/end ter-audit (#75) dan konversi (#29); tanpa delete (D14) |
| departments, positions, organization_periods | Tanpa grant anon; non-admin 0 baris. Proyeksi publik lewat `read_public_organization()` (D25) | SELECT `active_admin_read` | RPC ter-audit (#75); delete guard aktif (D14) |
| competitions, achievements, projects | SELECT row `PUBLISHED` (`achievements.project_id` mentah ditutup; relasi publik lewat `read_public_achievement_projects()` bila kedua sisi `PUBLISHED`, D40) | SELECT semua (`project_id` lewat `get_admin_achievement`) | RPC CRUD, publish, dan arsip ter-audit (#55, #89, #115); DML langsung ditutup |
| achievement_members, project_members | Proyeksi kolom aman non-admin; member_id ditutup (D21) | SELECT via `admin_*_members` & RPC admin | Dikelola atomik oleh RPC achievement/project |
| achievement_certificates | Tanpa grant anon/non-admin | SELECT `active_admin_read` / RPC admin | Dikelola atomik oleh RPC achievement |
| posts, events | SELECT kolom D41 pada baris `PUBLISHED` | SELECT semua | RPC create/update/publish/archive ter-audit (#77); DML & hard delete ditutup |

Semua tabel memakai RLS; `service_role` hanya SELECT pada seluruh tabel domain di atas dan tabel content #36. Matrix diperiksa dari katalog PostgreSQL schema gabungan, dibuktikan `tests/db/security.sql` dan `tests/db/content.sql`.

## Kontrak konten #11

Berlaku untuk `lib/backend/content.ts` (competition, achievement, project). Field DTO memakai snake_case sesuai kolom database.

- **Tanggal:** `registration_deadline`, `competition_date`, `achievement_date`, `start_date`, dan `end_date` bertipe `date`, dikirim `YYYY-MM-DD` tanpa jam dan zona waktu.
- **Level:** kode `content_level` = `INTERNAL`, `REGIONAL`, `NASIONAL`, `INTERNASIONAL` ([D20](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)). Label tampilan menjadi urusan frontend. Filter `level` di luar kode ini menghasilkan `VALIDATION_ERROR`.
- **Media:** `poster` (competition) dan `cover_image` (achievement, project) berisi referensi media, bukan URL, maksimal 500 karakter. Sertifikat ada di tabel `achievement_certificates` yang hanya terbaca admin aktif ([D21](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)). Pengikatan `upload_intents` dilepas dalam transaksi yang sama saat media diganti/dikosongkan lewat `update_*` atau record dihapus lewat `delete_*` agar memenuhi syarat `private.claim_media_cleanup`; intent berstatus `PUBLISHING` atau milik record lain tidak disentuh (#86).
- **Field D40 (#115):** `achievements` memiliki `project_id` (FK nullable ke `projects(id)`, `on delete set null`, ber-index `achievements_project_id_idx`), `featured` (`boolean not null default false`), dan `category` (`text` nullable, maksimal 120 karakter); `projects` memiliki `category` dengan constraint yang sama. Constraint database hanya menolak `category` yang kosong atau berisi spasi saja dan yang lebih dari 120 karakter; pemangkasan spasi di awal dan akhir dilakukan skema Zod (`achievementSchema`, `projectSchema`). Kolom `achievements.project_id` mentah tidak di-grant ke `anon` maupun `authenticated` (pola D21/D28): admin membacanya lewat `get_admin_achievement`, sedangkan `listPublicAchievements`/`getPublicAchievementBySlug` menambahkan `project: { id, slug, title } | null` dari RPC `read_public_achievement_projects()` yang hanya memancarkan relasi saat achievement dan project sama-sama `PUBLISHED`. Filter publik mendukung `category` dan `featured` pada achievement serta `category` pada project.
- **Anggota:** proyeksi publik `achievement_members`/`project_members` hanya `member_name` dan `role`. Anggota yang tertaut lewat `member_id` tampil dengan `member_name: null` sampai proyeksi D02 tersedia.
- **Visibilitas:** query publik selalu memfilter `publication_status = 'PUBLISHED'` dan tidak mengirim field `publication_status`.
- **Pencarian:** competition mencari `title` dan `organizer`, achievement mencari `title` dan `competition_name`, project mencari `title`. Karakter `, ( ) " ' \ * % _ :` dibuang dari kata kunci; hasil kosong berarti tanpa filter.
- **Pagination:** page di luar total baris (PostgREST `PGRST103`) menghasilkan `NOT_FOUND` 404. Mapping ini ada di `databaseError()` sehingga berlaku untuk semua domain.

Pemetaan DTO competition ke `Competition` di `types/competition.ts` (kontrak #24) dikerjakan `toCompetition` di `lib/services/contentMappers.ts` (#26); langkah migrasinya ada di [konvensi frontend](frontend-convention.md) §11:

| DTO backend | `Competition` frontend | Catatan |
| --- | --- | --- |
| `id` (UUID string) | `id` | |
| `title`, `slug`, `organizer`, `description` | sama | |
| `category` (nullable) | `category` (`string \| null`) | Tetap nullable; UI menangani `null` |
| `level` (`NASIONAL`, ...; nullable) | `level` (`ContentLevel \| null`, kode `content_level`) | Kode dibawa apa adanya; label dari `lib/format/labels.ts` (`CONTENT_LEVEL_LABELS`) |
| `registration_deadline` (`YYYY-MM-DD`, nullable) | `registrationDeadline` (`string \| null`, `YYYY-MM-DD`) | Tanpa jam; aturan zona waktu WITA menunggu [T06](DECISIONS.md#d-isu-terbuka) |
| `competition_date` (`YYYY-MM-DD`, nullable) | `competitionDate` (`string \| null`, `YYYY-MM-DD`) | Sama seperti di atas |
| `registration_url`, `guidebook_url` | `registrationUrl`, `guidebookUrl` | Nullable |
| `poster` (referensi media) | `poster` (`string \| null`, URL atau path siap `next/image`) | URL dari `publishedImageUrl` (#88); `null` bila tidak ada gambar atau `CLOUDINARY_CLOUD_NAME` belum diatur, dan UI menampilkan placeholder |
| `team_size`, `eligibility` | `teamSize`, `eligibility` | Nullable |
| `status` | `status` | Nilai sama (`UPCOMING` ... `FINISHED`); label dari `COMPETITION_STATUS_LABELS` |
| `featured` | `featured` | Parameter query backend berupa string GET (`z.stringbool()`); service mengubah boolean DTO dengan `String(query.featured)` |
| `created_at`, `updated_at` | tidak ada di DTO | UI tidak memakainya |
| Filter kosong (`status=`, `level=`) | Filter "Semua" | Hilangkan parameter; `ALL` ditolak |

Pemetaan DTO achievement dan project ke `types/portfolio.ts` (#26), oleh `toAchievement` dan `toProject` di file yang sama. Kolom lain hanya berganti ke camelCase:

| DTO backend | DTO frontend | Catatan |
| --- | --- | --- |
| `cover_image` (referensi media) | `coverImage` | Sama seperti `poster` |
| `achievement_members`, `project_members` (`member_name`, `role`) | `members: { id, name, role }[]` | `id` adalah nomor urut lokal, bukan id anggota. `name` `null` tampil sebagai "Anggota UVICS". Diurutkan menurut nama, karena proyeksi publik tidak punya kolom urutan ([T09](DECISIONS.md#d-isu-terbuka)) |
| `project: { id, slug, title } \| null` | Di daftar tetap apa adanya; di detail prestasi diganti data project lengkap dari `getPublicProjectBySlug` | `null` bila project tidak terbit |
| tidak ada di DTO project | `ProjectDetail.achievements` | Disusun service dari prestasi terbit yang relasinya menunjuk project tersebut |
| `created_at`, `updated_at` | tidak ada di DTO | UI tidak memakainya |

## Registration publik #28

Pendaftaran `/join` tidak membuat akun. Alur: Server Action `submitRegistrationAction` → `assertOrigin` (satu-satunya pengecekan origin aplikasi untuk `/join`; `proxy.ts` hanya mencakup `/admin` dan `/api/admin`) → `trustedIp` → `submitRegistration` di `lib/backend/registration.ts`: Zod `registrationSubmissionSchema` (strict, pesan Indonesia lewat `registrationErrorMap`) → `limitRegistration(email, ip)` → RPC `submit_registration`. Zod dijalankan sebelum limiter karena bucket email membutuhkan email ternormalisasi; input tidak valid tidak menyentuh database.

| Status RPC | Hasil |
| --- | --- |
| `SUBMITTED` | `{ ok: true, data: null }` tanpa ID |
| `CLOSED` (`registration_open` bukan JSON `true`) | `FORBIDDEN`; form menampilkan state tertutup |
| `DUPLICATE` (registration aktif atau NIM sudah member) | `CONFLICT`, `field_errors.nim` = pesan duplikat; respons sama untuk kedua kasus (D02) |
| `INVALID_DEPARTMENT` | `VALIDATION_ERROR`, `field_errors.preferred_department_id` |
| error RPC/bentuk tak dikenal | `SERVICE_UNAVAILABLE` tanpa detail |

Kuota `consume_rate_limit`: `registration_email_ip` 5/jam dan `registration_ip` 60/jam (NAT kampus); limiter gagal → 503. `submit_registration` hanya dapat dieksekusi `service_role` — pengecualian service client ketiga setelah limiter dan media; tidak ada grant DML langsung untuk role mana pun. Registration aktif per NIM ditegakkan index parsial `registrations_one_active_per_nim` (U19); `consent_at` diisi waktu database (U20). Membuka/menutup pendaftaran: toggle settings milik #30/#27; sebelum itu SQL operator di runbook.

## Kontrak review registrasi dan konversi anggota #29

Berlaku untuk `lib/backend/registration-review.ts` dan migration `20261029174600_registration_review_conversion.sql`. Server Action admin tetap memanggil `requireAdmin` lebih dulu.

- **Listing:** `listAdminRegistrations` memakai proyeksi listing #31 (`id, full_name, nim, study_program, batch, preferred_department_id, status, submitted_at`), filter `status`, search nama/NIM (`normalizeSearch`, minimal 2 karakter), order `created_at DESC, id DESC`, dan paginasi standar. Kontak, jawaban, `admin_notes`, dan `consent_at` hanya ada di `getAdminRegistrationById`.
- **Pilihan form admin (#78):** `listDepartmentOptions` mengembalikan semua departemen (termasuk nonaktif, agar pilihan lama pendaftar tetap bernama). `listPlacementOptions` hanya mengembalikan periode `UPCOMING`/`ACTIVE` dan posisi aktif. Keduanya membaca lewat sesi admin (RLS) dan hanya membantu form; RPC konversi tetap menjadi penentu.
- **Review:** `public.admin_review_registration(p_registration_id uuid, p_status text, p_admin_notes text default null)`. Transisi mengikuti issue #29: `SUBMITTED → UNDER_REVIEW`, `UNDER_REVIEW → ACCEPTED | REJECTED`. Status yang sama hanya memperbarui catatan; tanpa perubahan, tidak ada audit. `REJECTED` dan registration terkonversi bersifat final, sehingga accept/reject harus melewati `UNDER_REVIEW`. Masuk `ACCEPTED` mengisi `accepted_at` dan mengosongkan `rejected_at`, begitu pula sebaliknya. `p_admin_notes` null mempertahankan catatan, string kosong menghapusnya, maksimal 2000 karakter.
- **Konversi:** `public.admin_convert_registration_to_member(p_registration_id uuid, p_organization_period_id uuid, p_position_id uuid, p_start_date date, p_department_id uuid default null)`. Registration wajib `ACCEPTED` dan belum dikonversi (D12), periode bukan `ENDED` dan `p_start_date` di dalam rentang periode, posisi dan departemen aktif, serta NIM dan email belum dipakai member. Sesuai D24 + D29 (`20261128110000_position_levels_and_public_profile.sql`), `p_department_id` null hanya diizinkan untuk posisi berlevel `CORE` atau `ADVISOR`; posisi selain itu tanpa departemen ditolak dengan `23514` (`VALIDATION_ERROR`, `field_errors.department_id` pada wrapper `convertRegistrationToMember`). RPC membuat member `ACTIVE` dengan default `public_profile = false` (D31; tetap bukan bukti persetujuan per D02) dan `membership_histories`, mengisi `converted_member_id`, lalu menulis audit dalam satu transaksi (D13).
- **Level posisi (D29):** `positions.level` dibatasi check constraint ke `ADVISOR`, `CORE`, `STEERING_HELPER`, `COORDINATOR`, `PIC`, `MEMBER` (`23514` → `VALIDATION_ERROR`) dan divalidasi oleh `positionLevelSchema` (`POSITION_LEVELS`) di `lib/backend/organization.ts`.
- **Error:** guard bisnis → `P0001` (`CONFLICT`); check constraint/departemen posisi non-inti → `23514` (`VALIDATION_ERROR`); registration, periode, posisi, atau departemen tidak ditemukan → `P0002` (`NOT_FOUND`); sesi bukan admin → `42501` (`FORBIDDEN`). Saat konversi, `field_errors.department_id` hanya muncul untuk `23514` dengan `hint` bernilai `position_department_required`.

## Runtime CMS #30

Berlaku untuk `lib/backend/pages.ts`, `lib/backend/programs.ts`, `lib/backend/settings.ts`, dan migration `20261108100000_cms_runtime_mutations.sql`. Setiap fungsi admin memanggil `requireAdmin` lebih dulu, lalu RPC memeriksa ulang `private.has_active_admin_session()`.

- **Fungsi TS:** pages `listAdminPages`, `getAdminPage`, `createPage`, `updatePage`, `publishPage`, `archivePage`, serta publik `listPublicPages` dan `getPublicPageBySlug`. Programs memakai padanan yang sama (`listAdminPrograms` sampai `archiveProgram`, `listPublicPrograms`, `getPublicProgramBySlug`). Settings: `listAdminSettings`, `updateWebsiteSettings`, dan publik `getPublicSettings`.
- **RPC:** `create_page(jsonb)`, `update_page(uuid, jsonb)`, `archive_page(uuid)`, `create_program(jsonb)`, `update_program(uuid, jsonb)`, `archive_program(uuid)`, dan `update_website_settings(jsonb)`, ditambah `publish_page`/`publish_program` yang sudah ada. EXECUTE hanya untuk `authenticated`, dicabut dari `public`, `anon`, dan `service_role`.
- **Status:** create selalu `DRAFT`. Status hanya berubah lewat aksi terbit/arsip; update mengabaikan `status`, jadi tidak ada transisi kembali ke `DRAFT`. Terbit ulang dari `ARCHIVED` diizinkan dan mempertahankan `published_at` lama. Terbit dan arsip idempoten.
- **Update:** hanya key yang dikirim yang berubah. Tanpa perubahan nilai, baris tidak di-update (`updated_at` tetap) dan tidak ada audit.
- **Listing admin (D43):** maksimal 100 baris tanpa pagination. Pages `created_at DESC, id DESC`; programs `display_order ASC, created_at DESC, id DESC`.
- **Pengelola program (#76, D28):** `create_program` dan `update_program` menerima `department_id` opsional. Pada update, key absen mempertahankan FK, `null` melepasnya, dan UUID yang sama mempertahankan relasi meskipun departemen sudah nonaktif. UUID baru wajib merujuk departemen aktif. Pilihan yang tidak sah menghasilkan `23514`. Audit update hanya mencatat nama field yang berubah.
- **Pembacaan program (#76):** daftar/detail admin memakai `read_admin_programs(p_id uuid default null)`. Daftar/detail publik tetap membaca tujuh kolom program terbit lewat PostgREST, lalu menambahkan `department: { slug, name } | null` dari satu RPC `read_public_program_departments()` bila ada hasil. RPC mengembalikan satu objek JSONB dengan key UUID program. FK mentah hanya tersedia pada DTO admin. Urutan daftar publik adalah `display_order ASC, created_at DESC, id DESC`.
- **D44:** `programs.image`, `logo`, dan `favicon` tidak diedit dari admin sampai ada jalur publikasi media CMS. Zod menolak key tersebut, dan `create_program`/`update_program` mengabaikan `image` walaupun RPC dipanggil langsung. Isi halaman disimpan sebagai teks polos.
- **Settings:** `adminSettingsInputSchema` adalah allowlist `websiteSettingsSchema` tanpa `logo`/`favicon`, dengan telepon `08…` dinormalisasi ke `+62…` (D04). Key yang tidak dikirim tidak disentuh. `null` mengosongkan key teks dan disimpan sebagai JSON `null`, sehingga tidak tampil di reader publik; `organization_name`, `website_title`, `registration_open`, dan `maintenance_mode` tidak boleh `null`. Nilai non-null divalidasi SQL dengan `private.public_setting_is_valid(key, value)`, predikat yang juga dipakai `read_public_settings()`, sehingga nilai yang tersimpan selalu tampil di publik.
- **Error:** slug duplikat (`23505`) di create/update → `CONFLICT` dengan `field_errors.slug`. Key settings tak dikenal, nilai yang gagal predikat reader, atau `null` untuk key wajib → `23514` (`VALIDATION_ERROR`). ID tidak ditemukan → `P0002` (`NOT_FOUND`). Sesi bukan admin → `42501` (`FORBIDDEN`).

## Mutasi admin organisasi #75

Berlaku untuk `lib/backend/organization.ts` dan migration `20261128120000_organization_admin_mutations.sql` (bergantung pada #74). Setiap fungsi TS memanggil `requireAdmin(client)` lebih dulu, memvalidasi input dengan Zod strict, memanggil satu RPC ter-audit (D13), lalu mengembalikan DTO langsung dan melempar `AppError` untuk galat (pola #30, sama dengan `lib/backend/pages.ts` dan `lib/backend/programs.ts`). Server Action admin membungkusnya dengan `mutate()` dari `lib/admin/server.ts` menjadi `{ ok, data | error }`.

- **Fungsi TS:**
  - Periode: `createOrganizationPeriod`, `updateOrganizationPeriod`, `activateOrganizationPeriod`, `endOrganizationPeriod`, `deleteOrganizationPeriod`.
  - Departemen: `createDepartment`, `updateDepartment`, `setDepartmentActive`, `deleteDepartment`.
  - Posisi: `createPosition`, `updatePosition`, `setPositionActive`, `deletePosition`.
  - Histori keanggotaan: `assignMembershipHistory`, `endMembershipHistory`.
- **RPC:** `admin_create_organization_period(jsonb)`, `admin_update_organization_period(uuid, jsonb)`, `admin_activate_organization_period(uuid)`, `admin_end_organization_period(uuid)`, `admin_delete_organization_period(uuid)`, `admin_create_department(jsonb)`, `admin_update_department(uuid, jsonb)`, `admin_delete_department(uuid)`, `admin_create_position(jsonb)`, `admin_update_position(uuid, jsonb)`, `admin_delete_position(uuid)`, `admin_assign_membership_history(jsonb)`, dan `admin_end_membership_history(uuid, date, text)`. EXECUTE hanya untuk `authenticated`, dicabut dari `public`, `anon`, dan `service_role`; seluruh helper `private.require_json_object` / `private.parse_json_*` dicabut dari semua role client.
- **Periode organisasi (D07):** create selalu `UPCOMING`; `update` hanya mengubah `name`, `start_date`, `end_date` (tanpa menyentuh `status`) dan menolak penyempitan rentang yang mengeluarkan histori eksisting (`CONFLICT`). `activate` mengizinkan `UPCOMING → ACTIVE` (idempoten bila sudah `ACTIVE`; menolak `ENDED` atau bila periode lain sedang `ACTIVE` dengan `CONFLICT`, termasuk secara konkuren). `end` mengizinkan `ACTIVE → ENDED` (idempoten bila sudah `ENDED`; menolak `UPCOMING` dengan `CONFLICT`) tanpa menghapus histori.
- **Departemen & posisi (D24, D29):** `update` hanya mengubah field yang dikirim; no-op tidak menulis `UPDATE` maupun audit. `setDepartmentActive` / `setPositionActive` memakai `admin_update_department` / `admin_update_position` dengan `{ active }`. Mengubah level posisi dari `CORE`/`ADVISOR` menjadi non-inti ditolak (`CONFLICT`) bila posisi tersebut masih dipakai histori tanpa departemen.
- **Histori keanggotaan (D14, D24):** hanya member aktif (belum di-soft-delete), periode belum `ENDED`, serta posisi dan departemen aktif yang dapat ditempatkan. Posisi selain `CORE`/`ADVISOR` tanpa departemen ditolak (`23514` → `VALIDATION_ERROR`, `field_errors.department_id`). `end_date` sebelum `start_date` ditolak (`23514` → `VALIDATION_ERROR`, `field_errors.end_date`); tanggal di luar rentang periode ditolak (`CONFLICT`). `endMembershipHistory` mempertahankan catatan lama bila `notes` tidak dikirim (`null` di SQL), menghapus catatan bila `null` atau `""`/spasi, idempoten bila `end_date` dan catatan sama, menolak penimpaan `end_date` atau catatan pada penempatan yang sudah berakhir (`CONFLICT`), dan tidak memiliki RPC hapus.
- **Delete guard (D14, PRD §40):** periode aktif atau direferensikan `membership_histories`, departemen yang direferensikan `membership_histories`, `registrations.preferred_department_id`, atau `programs.department_id`, serta posisi yang direferensikan `membership_histories` ditolak (`CONFLICT`); nonaktifkan sebagai gantinya.
- **Error:** slug departemen duplikat (`23505`) → `CONFLICT` dengan `field_errors.slug`; pelanggaran tanggal/level/payload (`23514`) → `VALIDATION_ERROR`; pelanggaran guard bisnis/delete (`P0001`/`23503`/`23001`) → `CONFLICT`; ID tidak ditemukan (`P0002`) → `NOT_FOUND`; sesi bukan admin (`42501`) → `FORBIDDEN`. Untuk `23514`, `hint` bernilai `position_department_required` dipetakan ke `field_errors.department_id` pada histori keanggotaan dan `end_date_before_start_date` ke `field_errors.end_date` pada periode atau histori keanggotaan.

## Kontrak berita dan event #77

Berlaku untuk `lib/backend/news.ts`, `lib/backend/events.ts`, dan migration `20261213100000_news_events_backend.sql`. Setiap fungsi admin memanggil `requireAdmin` lebih dulu, lalu RPC memeriksa ulang `private.has_active_admin_session()`.

- **Tabel & status:** `posts` (`status`: `content_status` default `DRAFT`, `category` dan `author` teks nullable, `published_at` wajib saat `PUBLISHED`) dan `events` (`publication_status`: `content_status` default `DRAFT`, `status`: `event_status` `UPCOMING | ONGOING | FINISHED | CANCELLED` diisi admin sampai T06, `end_at >= start_at`). Hapus permanen tidak disediakan (PRD §40); arsip memakai `archive_post` / `archive_event`.
- **Query publik D41:** `listPublicPosts` / `getPublicPostBySlug` memfilter `status = 'PUBLISHED'`, mencari `title` dan `content` (PRD §41), serta memetakan ke DTO `NewsArticle` (`publishedAt` `YYYY-MM-DD` WITA via `toWitaDate`). `listPublicEvents` / `getPublicEventBySlug` memfilter `publication_status = 'PUBLISHED'` dan memetakan ke DTO `PublicEvent` (`startAt`, `endAt`, `registrationUrl`). `created_at` dan `updated_at` dicabut dari grant `anon` dan tidak dipilih query publik.
- **Media:** `posts.thumbnail` dan `events.poster` menyimpan UUID `upload_intents` (`COMPLETED`, `HELD`, kategori `poster`/`thumbnail`/`gallery`) yang diikat lewat `private.validate_content_media`. Penggantian atau pengosongan lewat `update_post` / `update_event` melepas ikatan intent lama dalam transaksi yang sama, menjaga intent berstatus `PUBLISHING`.
- **Error:** slug duplikat (`23505`) di create/update → `CONFLICT` dengan `field_errors.slug`. `end_at` sebelum `start_at` → `VALIDATION_ERROR` dengan `field_errors.end_at`. ID tidak ditemukan → `P0002` (`NOT_FOUND`). Sesi bukan admin → `42501` (`FORBIDDEN`).

## API admin konten #114

Berlaku untuk `lib/backend/content-admin.ts` (modul terpisah satu arah yang memakai ulang skema dan helper dari `lib/backend/content.ts`, tanpa re-export balik agar tidak mencampur batas auth admin ke modul publik). Setiap fungsi memanggil `requireAdmin` lebih dulu, lalu query/RPC tetap ditegakkan oleh RLS dan `private.has_active_admin_session()`.

- **Fungsi baca admin (D43):** `listAdminCompetitions`, `listAdminAchievements`, dan `listAdminProjects` mengembalikan semua `publication_status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`) dengan batas maksimal 100 baris serta filter `search` (`normalizeSearch`), `publication_status`, dan filter domain (kompetisi: `status`, `level`, `category`, `featured`; prestasi: `level`; project: `status`, `featured`). `listAdminAchievements` memilih kolom eksplisit tanpa `project_id`, karena kolom itu tidak di-grant ke `authenticated` (D40) dan `select("*")` akan gagal `42501`. `getAdminCompetition` membaca langsung dari `competitions`; `getAdminAchievement` dan `getAdminProject` memanggil RPC `get_admin_achievement` / `get_admin_project` untuk menyertakan `members`, serta `certificate_file` privat (D21) dan `project_id` (D40) pada prestasi.
- **Fungsi mutasi admin:** `create*`, `update*`, `publish*`, dan `archive*` untuk `Competition`, `Achievement`, dan `Project` membungkus RPC ter-audit #55 dan #89 (`create_*`, `update_*`, `publish_*`, `archive_*`) dan siap dibungkus helper `mutate` di Server Action. Karena RPC `publish_*` mengembalikan `void`, fungsi `publishCompetition`, `publishAchievement`, dan `publishProject` memanggil `getAdmin*` setelah RPC sukses (mengikuti pola `publishPage`). Hapus permanen (`delete_*`) di luar cakupan #114.
- **Validasi & DTO:** skema input memakai ulang `.shape` dari `competitionSchema`, `achievementSchema`, `projectSchema`, dan `contentMemberSchema`; skema `update*` menghapus `.default()` (`description`, `status`, `featured`) sehingga partial update hanya mengirim field yang benar-benar diberikan. Field tak dikenal ditolak (`.strict()`). `members` dengan `member_id` ganda (tanpa membedakan huruf besar kecil) ditolak sebagai `VALIDATION_ERROR` dengan `field_errors.members`; peserta tanpa `member_id` boleh lebih dari satu. DTO tervalidasi Zod: `adminCompetitionDto`, `adminAchievementDto`, `adminAchievementMutationDto`, `adminAchievementDetailDto`, `adminProjectDto`, dan `adminProjectDetailDto` (payload malformed → `SERVICE_UNAVAILABLE`).
- **Field D40 (#115):** input prestasi menerima `project_id`, `featured`, dan `category`; input project menerima `category`. `featured` dan `category` ada di semua DTO prestasi, `category` di semua DTO project. `project_id` hanya ada di `adminAchievementMutationDto` (hasil `createAchievement`, `updateAchievement`, `archiveAchievement`) dan `adminAchievementDetailDto`, tidak di `adminAchievementDto` yang dipakai daftar. `project_id` yang tidak merujuk project mana pun (`23503`) → `CONFLICT` tanpa `field_errors`.
- **Error:** slug duplikat (`23505`) → `CONFLICT` dengan `field_errors.slug`; member ganda sudah ditolak skema, jadi tidak pernah dilaporkan sebagai slug duplikat. Referensi media ditolak (`22023`) → `VALIDATION_ERROR` dengan `field_errors` pada field media non-null yang dikirim (`poster`, `cover_image`, `certificate_file`) tanpa mencocokkan teks `error.message`/`error.details` (#121); penolakan gate #88 hanya menandai field gambarnya. UUID tidak valid atau `P0002` → `NOT_FOUND`. Sesi bukan admin (`42501`) → `FORBIDDEN`.
- **Privasi sertifikat (D21/U18):** `certificate_file` hanya tersedia di `adminAchievementDetailDto` (`getAdminAchievement` dan `publishAchievement`) dan tidak pernah dipilih atau dikembalikan oleh `listPublicAchievements` maupun `getPublicAchievementBySlug`.

## Gate publikasi media & kontrak UUID ke URL #88

Berlaku untuk migration `20261224100000_content_publish_media_gate.sql` dan `lib/media/published-image.ts` ([D48](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)).

- **Gate:** trigger `<tabel>_public_media` (`before insert or update`, fungsi privat `private.require_public_media()`) memeriksa gambar setiap baris yang berstatus `PUBLISHED`: `competitions.poster`, `achievements.cover_image`, `projects.cover_image`, `posts.thumbnail`, dan `events.poster`. Karena berada di tabel, aturannya sama untuk `publish_*`, `update_*`, dan SQL operator; badan RPC tidak perlu memanggil pemeriksaan sendiri.
- **Syarat gambar:** `NULL` atau teks kosong boleh terbit. Selain itu intent-nya harus `COMPLETED`, `HELD`, `PUBLIC`, dan terikat ke record tersebut (dibaca `private.assert_media_is_public` dengan kunci `FOR SHARE`). `PRIVATE`, `PUBLISHING`, `FAILED`, teks bukan UUID, atau gambar milik record lain ditolak `22023` dengan `hint` `media_not_public` (`DB_ERROR_HINT.MEDIA_NOT_PUBLIC`), dan seluruh mutasi dibatalkan.
- **Pengecualian:** baris yang sudah `PUBLISHED` dan gambarnya tidak berubah tidak diperiksa ulang, supaya judul atau isinya tetap bisa diperbaiki. Baris yang terbit sebelum migration diperiksa operator dengan query di [runbook](BACKEND_OPERATIONS.md#media-dan-kegagalan-lintas-provider).
- **Mengganti gambar konten terbit:** unggah, `publishMedia` dengan `reference_type` dan ID record itu, lalu `update_*`. Urutan sebaliknya ditolak gate.
- **Sertifikat prestasi tetap privat:** `achievement_certificates.certificate_file` (D21/U18) tidak diperiksa gate karena tidak pernah tampil untuk `anon`.
- **Error admin:** `publish*` dan `update*` di `content-admin.ts`, `news.ts`, dan `events.ts` mengubah `hint` itu menjadi `VALIDATION_ERROR` dengan `field_errors` pada field gambar (`poster`, `cover_image`, atau `thumbnail`), lewat `databaseError(error, imageField)`. `22023` tanpa `hint` ini tidak berubah perilakunya.
- **Kontrak UUID ke URL:** kolom gambar tetap menyimpan UUID intent. Mapper publik memanggil `publishedImageUrl(uuid)` (khusus server), yang menghasilkan `https://res.cloudinary.com/<cloud_name>/image/upload/c_limit,w_1600,q_auto,f_auto/v1/uvics/published/<uuid>`. Tidak ada kolom, RPC, atau pembacaan `private.upload_intents`: public ID selalu `uvics/published/<uuid>` dan tidak pernah ditimpa, sehingga versi dan ekstensi tidak dibutuhkan. Hasilnya `null` bila nilainya `null`, bukan UUID, atau `CLOUDINARY_CLOUD_NAME` belum diatur (API key dan secret tidak dibutuhkan); komponen lalu menampilkan ikon pengganti. Komponen tidak boleh memasukkan UUID mentah ke `src`.
- **Pemakai:** kompetisi, prestasi, dan project (`lib/services/contentMappers.ts`). Berita dan event memakai fungsi yang sama saat #119 beralih dari mock. `publicImageUrl` dan `CloudinaryImage` tetap dipakai untuk foto anggota yang DTO-nya membawa versi dan format.
