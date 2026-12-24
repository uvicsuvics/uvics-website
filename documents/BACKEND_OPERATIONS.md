# Backend operations — issue #7

## Target, environment, dan migration

Gunakan `.env.example`. Tooling memuat `.env.local` melalui `@next/env` dan memeriksa URL cocok dengan `SUPABASE_PROJECT_REF`. Secret key (atau legacy service-role), DB password, dan Cloudinary secret hanya server/operator. Publishable key adalah key client. `APP_ORIGIN` harus origin persis tanpa trailing slash; HTTP hanya localhost, production HTTPS. Vercel memakai IP dari header Vercel tervalidasi; hosting lain memerlukan adapter eksplisit.

```sh
npm run db:migrate -- <project-ref-terverifikasi>
npm run db:types
npm run cloudinary:setup -- <cloud-name-terverifikasi>
npm run admin:provision
```

Runner migration memakai psql/TLS, transaksi, advisory lock, checksum, dan riwayat `supabase_migrations.schema_migrations`. Migration terapan tidak diedit; tambahkan migration lanjutan. Jangan menjalankan reset hosted atau baseline tool lain atas riwayat ini. `PSQL_BIN` boleh menunjuk binary lokal. Host langsung `db.<ref>.supabase.co` hanya IPv6; pada jaringan IPv4, isi `SUPABASE_DB_POOLER_HOST` dari **session pooler resmi Dashboard Connect** agar migration, seed, verifikasi, dan generator tersambung lewat pooler. Password tidak masuk history shell/log. Migration/provisioning tidak berjalan saat build/request.

Types dari schema yang sama dengan `test:db`: `supabase gen types --db-url` menjalankan pg-meta di **container** (Docker/Podman), sehingga Postgres disposable harus terjangkau dari container. Jalankan Postgres di runtime container yang sama dengan port yang di-publish ke loopback (mis. `podman run --rm -p 127.0.0.1:<port>:5432 -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine`), terapkan `tests/db/bootstrap.sql` lalu semua migration, kemudian `SUPABASE_DB_URL=postgresql://postgres@127.0.0.1:<port>/postgres npm run db:types` dan `npx prettier --write types/database.ts`. Postgres yang listen di loopback host Windows tidak terjangkau dari container pg-meta.

Preflight #28 sebelum `db:migrate` hosted, read-only. Semua hitungan harus nol; selain itu berhenti dan koordinasi dengan pemilik data, karena CHECK dan index parsial migration `20261011100000` mengevaluasi baris yang sudah ada:

```sql
select
  count(*) filter (where batch not between 2000 and 2100) as batch_out_of_range,
  count(*) filter (where char_length(skills) > 1000 or char_length(experience) > 1000) as text_over_1000,
  count(*) filter (where char_length(motivation) > 2000) as motivation_over_2000
from public.registrations;
select nim, count(*) from public.registrations
where status in ('SUBMITTED', 'UNDER_REVIEW') or (status = 'ACCEPTED' and converted_member_id is null)
group by nim having count(*) > 1;
```

Preflight #74 sebelum `db:migrate` hosted, read-only. Pastikan tidak ada baris `public.positions` dengan `level` di luar daftar pemetaan migration `20261128110000` (harus nol baris), dan tinjau baris `public.members` lama yang masih bernilai `public_profile = true` untuk keputusan PM sebelum diterapkan ke hosted (migration #74 hanya mengubah default kolom menjadi `false`):

```sql
select id, name, level
from public.positions
where level not in ('ADVISOR', 'CORE', 'STEERING_HELPER', 'COORDINATOR', 'PIC', 'MEMBER')
  and upper(btrim(regexp_replace(level, '[[:space:]_-]+', '_', 'g'), '_')) not in (
    'ADVISOR', 'PEMBINA', 'CORE', 'CORE_TEAM', 'EXECUTIVE', 'INTI', 'PENGURUS_INTI',
    'STEERING_HELPER', 'COORDINATOR', 'KOORDINATOR', 'MANAGEMENT',
    'PIC', 'PERSON_IN_CHARGE', 'MEMBER', 'STAFF', 'ANGGOTA'
  );

select
  count(*) filter (where public_profile = true) as legacy_public_true,
  count(*) as total_members
from public.members;
```

Membuka pendaftaran sebelum RPC settings #30 tersedia: admin belum dapat mengubah settings dari dashboard, jadi operator membuka atau menutupnya dengan SQL terkontrol setelah memverifikasi target project. Hanya dengan konfirmasi pengguna; nilai selain JSON `true` berarti tertutup.

```sql
insert into public.website_settings(key, value) values ('registration_open', 'true'::jsonb)
on conflict (key) do update set value = excluded.value;
```

Verifikasi Dashboard/API Auth: signup OFF, anonymous OFF, email/password ON, single-session OFF, JWT expiry 3600, refresh rotation ON. SQL tidak mengubah Dashboard Auth. Selaraskan site URL/callback dengan origin saat rilis. SMTP/reset email tidak dibangun. Provisioning menerima identitas operator dan password tersembunyi, memakai Auth Admin API dengan email_confirm, lalu profil admin. Akun existing tidak direset/dipromosikan. Kegagalan profil menyebut UUID untuk rekonsiliasi; jangan membuat duplikat.

Untuk provisioning noninteraktif yang telah diotorisasi operator, simpan JSON lokal berisi `name`, `email`, dan `password` dalam `.runtime/`, kemudian jalankan `npm run admin:provision -- --from-file .runtime/<identity>.json --project <project-ref-terverifikasi>`. Nilai credential tidak menjadi argumen command atau log; konfirmasi target eksplisit wajib. File ini tidak masuk Git dan tidak boleh dipakai sebagai fixture tes rutin. Mode tanpa argumen tetap memakai prompt password tersembunyi.

Deadline satu jam berasal dari `auth.sessions.created_at`. Narrow reader memakai owner postgres karena schema Auth hosted tidak dapat didelegasikan oleh operator; fungsi arbitrary-ID tidak dapat dieksekusi client/service-role. Tidak ada mutasi struktur/data Auth. Cleanup counter pg_cron `uvics-rate-limit-cleanup` berjalan setiap 15 menit, batch 1000 expired rows. PostgreSQL vanilla mungkin tanpa pg_cron; jadwal hosted harus diperiksa terpisah.

Next dev dikonfigurasi `logging.serverFunctions=false`: default versi ini mencetak argumen Action termasuk password. Jangan mengaktifkan kembali pada form autentikasi.

## Media dan kegagalan lintas provider

Preset `uvics_image_2mb_v1`, `uvics_image_5mb_v1`, `uvics_pdf_10mb_v1`: signed, authenticated, overwrite=false, **access_control token-only**. Account mengabaikan preset max_file_size; pre-upload eval menolak ukuran/format aktual. Eval, ACL, format, preset, public ID, timestamp, overwrite ikut ditandatangani. Completion memverifikasi metadata provider lagi.

Authenticated saja belum cukup: respons upload menyertakan signed delivery URL. ACL token-only memblokir CDN original/derivative meski URL signed. Pembatasan tersedia pada account ini tanpa membeli premium token delivery; aplikasi tidak menerbitkan token CDN. Endpoint privat memeriksa admin/owner, mengambil `private_download_url` API berumur 60 detik **di server**, lalu stream no-store. URL API tidak diberikan ke browser. PDF memakai image resource dengan format aktual pdf. Lihat [Cloudinary access control](https://cloudinary.com/documentation/control_access_to_media).

`publishMedia` hanya internal, dengan callback izin konten/consent domain. Salinan deterministik dibuat dengan ACL tertutup, metadata/izin diperiksa lagi, akses dibuka, lalu publication+audit disimpan. Retry tidak membuat salinan ganda. Kegagalan berusaha menutup ACL kembali, menandai FAILED, dan mengembalikan 503. Jika kompensasi provider/DB gagal, log kode rekonsiliasi; operator memeriksa exact public ID dan kedua asset ID. Ini bukan transaksi atomik lintas provider. Pencabutan publikasi/consent setelahnya menjadi tanggung jawab workflow domain, termasuk menutup CDN.

PUBLISHING menolak publisher kedua (409). Jika proses terputus, operator memastikan tidak ada request aktif, memeriksa salinan/izin, menutup ACL bila perlu, lalu menandai FAILED melalui SQL terkontrol sebelum retry. Tidak ada endpoint generic untuk mengubah status. Jangan membebaskan slot sumber selama signature masih berlaku.

Pemeriksaan #88, read-only. Trigger migration `20261224100000` tidak memeriksa baris yang sudah terbit sebelumnya, jadi jalankan query ini sebelum dan sesudah `db:migrate` hosted. Hasil yang diharapkan nol baris. Baris yang muncul menampilkan gambar rusak di halaman publik dan UUID-nya terbaca `anon`: publikasikan gambarnya atau kosongkan kolomnya, setelah berkoordinasi dengan pemilik konten.

```sql
select c.jenis, c.id, c.slug, c.media, i.publication_status
from (
  select 'competition' as jenis, id, slug, poster as media from public.competitions where publication_status = 'PUBLISHED'
  union all select 'achievement', id, slug, cover_image from public.achievements where publication_status = 'PUBLISHED'
  union all select 'project', id, slug, cover_image from public.projects where publication_status = 'PUBLISHED'
  union all select 'post', id, slug, thumbnail from public.posts where status = 'PUBLISHED'
  union all select 'event', id, slug, poster from public.events where publication_status = 'PUBLISHED'
) c
left join private.upload_intents i
  on i.id::text = c.media and i.reference_type = c.jenis and i.reference_id = c.id
  and i.status = 'COMPLETED' and i.cleanup_status = 'HELD'
where btrim(c.media) <> '' and i.publication_status is distinct from 'PUBLIC'
order by c.jenis, c.slug;
```

## Pengujian pra-go-live

```sh
npm run verify:auth -- <project-ref-terverifikasi>
```

Server uji memakai namespace `RATE_LIMIT_NAMESPACE=issue7_<run>`. Kemudian set `RUN_HOSTED_TESTS=1` dan jalankan `npm run test:e2e -- tests/e2e/auth.spec.ts tests/e2e/media.spec.ts`. Tes ini memutasi fixture hosted; jangan jalankan setelah data live masuk. CI hanya memakai unit dan DB disposable tanpa credential hosted. `test:db` menguji batas waktu dengan Auth tiruan lokal, tanpa mengubah clock/row hosted. Suite `tests/db/security.sql` (#31) membuktikan allow/deny CMS/settings, penutupan DML langsung, context audit, dan rollback audit; setiap migration security baru wajib lulus suite ini sebelum `db:types`.

Identitas fixture pada `.runtime/auth-fixtures.json`; credential terpisah di `.runtime/auth-credentials.json`. Keduanya ignored; jangan cetak/upload. Manifest media ditulis sebelum upload dan menyimpan ID/deadline cleanup. Publikasi sample dapat diuji dengan `node --conditions=react-server --import tsx scripts/verify-publication.mts <project-ref> <media-manifest>`.

HTTPS smoke memakai build produksi di belakang TLS localhost dan sertifikat uji, tanpa mengubah trust OS. `TEST_APP_URL=https://localhost:3000` menerima sertifikat lokal hanya pada alamat itu. Test mengubah hint expiry cookie fixture untuk memicu refresh nyata, lalu memeriksa ID sesi tetap, Secure/Lax/host-only, dan no-store. Next dev menimpa Cache-Control halaman menjadi no-cache/must-revalidate; bukti no-store halaman harus berasal dari production build.

### Bukti login/logout admin hosted (#56)

Semua langkah memakai satu run fixture yang sama:

1. Arsipkan `.runtime/auth-fixtures.json` dan `.runtime/auth-credentials.json` dari run lama bila ada.
2. `npm run verify:auth -- <project-ref-terverifikasi>`.
3. `npm run build`, lalu `next start` dengan `RATE_LIMIT_NAMESPACE=issue7_<run>` dan `APP_ORIGIN=http://localhost:3000`. Jalankan `RUN_HOSTED_TESTS=1 npx playwright test tests/e2e/auth.spec.ts`.
4. Ulangi untuk HTTPS: `next start -p 3001 -H 127.0.0.1` dengan `APP_ORIGIN=https://localhost:3000`, proxy TLS di port 3000 (sertifikat self-signed sementara di luar repo) yang meneruskan ke 3001 sambil mengirim `x-forwarded-proto: https` dan `x-forwarded-host` asli, lalu jalankan tes yang sama dengan `TEST_APP_URL=https://localhost:3000`.
5. Setelah kedua pass lulus, `node scripts/retire-fixtures.mjs <project-ref-terverifikasi>`. Jangan retire sebelum tes lulus, karena run yang sudah retired tidak bisa dipakai lagi.

Run 6 Desember 2026: verify:auth PASS (9 cek, termasuk kredensial salah ditolak serta signup publik dan anonymous mati), `auth.spec.ts` 4/4 lulus di HTTP dan HTTPS, lalu tiga fixture dinonaktifkan dan di-ban. `media.spec.ts` tidak dijalankan pada run ini.

## Cleanup terarah

```sh
node scripts/cleanup-media.mjs <project-ref> <cloud-name> .runtime/media-<run>.json
# --apply setelah memeriksa dry-run
# --release-fixture hanya untuk reference issue7_fixture dan owner fixture tercatat
```

Cleanup memeriksa owner/ID/waktu database, menolak referensi aktif, dan menahan slot sampai **issued_at + 65 menit**. Claim READY dikomit sebelum delete provider; RPC menolak reuse. Script menginventaris exact ID pada image/raw/video dan authenticated/upload, menyimpan asset ID, delete berdasarkan asset ID, memverifikasi 404, lalu menandai CLEANED. Retry melanjutkan READY; tidak delete global prefix/reset DB.

HELD berarti jalankan kembali setelah deadline manifest; tidak perlu blocking sleep satu jam. Sebelum go-live: inventaris manifest, bersihkan aset eligible, lalu row upload sintetis, profil admin sintetis, dan Auth user sintetis berdasarkan UUID melalui Admin API. Pertahankan audit kecuali ada persetujuan operator khusus, juga schema/policy/preset/admin/konten final. Nonaktifkan/ban fixture usai pengujian. Cleanup go-live, backup/pemulihan, region/biaya rilis tetap pekerjaan persiapan production.

Seed CMS dan konten (`scripts/seed-cms.sql`) menulis baris sintetis ber-ID tetap, termasuk konten `PUBLISHED` dan `featured`. Sebelum go-live, hapus baris berikut berdasarkan ID (prefiks `00000000-0000-4000-8000-000000000…`, slug berawalan `seed-`):

| Tabel | ID |
| --- | --- |
| `pages` | `…0901`, `…0902` |
| `programs` | `…0911`, `…0912` |
| `competitions` | `…0921`, `…0922` |
| `achievements` | `…0931`, `…0932` (anggota `…0941`–`…0943` ikut terhapus cascade) |
| `projects` | `…0951`, `…0952` (anggota `…0961`, `…0962` ikut terhapus cascade) |

## Recovery dan portability tambahan

Timeout respons finish bukan bukti rollback: adapter membaca ulang intent dan merekonsiliasi publication committed. Retry row PUBLIC memeriksa metadata/ACL provider; bila tertutup akibat kompensasi, izin diperiksa lagi dan ACL dipulihkan sebelum URL dikembalikan. Kegagalan rekonsiliasi tetap 503/log aman.

Checksum memakai LF kanonis; .gitattributes menjaga SQL LF di Windows/Linux tanpa mengubah checksum migration terapan.

Setelah tes selesai, jalankan `node scripts/retire-fixtures.mjs <project-ref>` untuk menonaktifkan profil dan ban tiga identitas sintetis yang telah dicocokkan UUID/email. Akun serta intent tetap dipertahankan untuk cleanup terarah. Script verify:auth menolak reuse run retired; arsipkan manifest/credential lama jika memulai run baru, jangan aktifkan kembali fixture lama.
