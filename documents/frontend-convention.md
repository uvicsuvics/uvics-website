# Konvensi Frontend UVICS

**Cakupan:** cara menambah halaman publik, mengambil data, menampilkan state, dan membaca environment di frontend. Aturan umum kode (TypeScript, warna, gambar, animasi, import, a11y) ada di [AGENTS.md](../AGENTS.md) dan tidak diulang di sini.

**Acuan:** [Design system](../design.md) · [Spesifikasi halaman publik](UVICS_Public_Website_Page_Specification.md) · [Arsitektur](ARCHITECTURE.md) · [Keputusan](DECISIONS.md) · Issue #1 (fondasi) dan #24 (kontrak data access Sprint 2)

---

## 1. Lokasi file

Struktur tetap di root repo seperti di AGENTS.md; tidak ada folder `src/`.

| Jenis | Lokasi |
| --- | --- |
| Halaman publik | `app/(public)/<route>/page.tsx`; halaman informasi di `app/(public)/(marketing)/` |
| Header, footer | `components/layout/` |
| Blok besar satu halaman | `components/sections/` |
| Primitif reusable (Button, Badge, state, Pagination) | `components/ui/` |
| Komponen satu domain | `components/<domain>/`, mis. `components/competitions/` |
| Struktur navigasi | `config/public-navigation.ts` |
| DTO publik (bentuk data yang dibaca UI) | `types/<domain>.ts`, mis. `types/competition.ts` |
| Fungsi pengambil data | `lib/services/<domain>Service.ts` |
| Kontrak query (parameter URL, pagination) | `lib/services/query.ts` |
| Format tanggal dan label tampilan | `lib/format/date.ts`, `lib/format/labels.ts` |
| Mock data | `data/mock/<domain>.ts` |
| Gambar dan logo statis | `public/images/...`, `public/logo/` (disajikan Next.js dari `public/`) |

## 2. Routing publik

Route memakai slug bahasa Inggris dari PRD dan navbar, huruf kecil, kebab-case. Detail memakai `[slug]`, mis. `/competitions/[slug]`.

| Status | Route |
| --- | --- |
| Sudah dibangun | `/`, `/about`, `/vision-mission`, `/organization`, `/departments` dan `/departments/[slug]`, `/programs` dan `/programs/[slug]`, `/competitions` dan `/competitions/[slug]`, `/achievements` dan `/achievements/[slug]`, `/projects` dan `/projects/[slug]`, `/events` dan `/events/[slug]`, `/news` dan `/news/[slug]`, `/contact`, `/join`, `/register` |
| Placeholder | `/members`, `/alumni`, `/gallery` |
| Redirect permanen (`next.config.ts`) | `/blog` ke `/news`, `/blog/[slug]` ke `/news/[slug]` ([D30](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)) |
| Sisa template (ditangani #49 sesuai D30) | `/pricing`, `/batch`, `/forgot-password` |

- Placeholder memakai `PagePlaceholder` (`components/sections/PagePlaceholder.tsx`) agar link navigasi tidak 404. Halaman sebenarnya **mengganti isi file yang sama**; jangan membuat route baru dengan nama lain.
- Keputusan route sudah diambil PM; penerapan yang tersisa dikerjakan #49: `/join` kanonis dan `/register` diarahkan ke `/join` ([D26](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)); `/news` kanonis, `/pricing` dan `/forgot-password` dihapus, `/batch` disembunyikan ([D30](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)); `/members` dan `/alumni` tidak masuk MVP ([D32](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)). `/vision-mission` sudah diputuskan menjadi halaman sendiri ([D19](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)).

## 3. Layout dan navigasi

- `app/(public)/layout.tsx` merender `SiteHeader`, satu `<main>`, dan `SiteFooter`. Halaman membungkus isinya dengan `<div>` atau `<section>`, bukan `<main>`.
- Navbar dan kolom footer dibaca dari `PUBLIC_NAVIGATION`. Menambah atau mengganti route di menu cukup di config itu; footer ikut berubah.

## 4. Mengambil data

```text
Server Component (page.tsx)
  → lib/services/<domain>Service.ts      fungsi async, signature stabil, mengembalikan DTO dari types/
      → kompetisi, prestasi, project: serverClient() + lib/backend/content.ts,
        dipetakan ke DTO oleh lib/services/contentMappers.ts
      → domain lain (lihat §10): data/mock/<domain>.ts
  → props → section / komponen (boleh client component)
```

Aturan:

- Service adalah satu-satunya pintu data dan selalu mengembalikan DTO dari `types/`. Page dan komponen tidak mengimpor `@/data/...`, nilai dari `@/lib/mock-data/...`, maupun `@/types/database` (dijaga `tests/unit/public-data-boundary.test.ts`).
- UI tidak mengimpor `@/types/database`. Daftar nilai enum yang dibutuhkan UI diekspor ulang dari `types/<domain>.ts`, contoh `COMPETITION_STATUSES` di `types/competition.ts`.
- Service bersifat `async` walau sumbernya mock, supaya pemanggil tidak berubah saat sumber diganti.
- Daftar berpagination: `get<Domain>s(query?): Promise<Paginated<T>>`, contoh `getCompetitions`. Domain kecil yang tidak dipaginasi: `Promise<T[]>`.
- Detail: `get<Domain>BySlug(slug): Promise<T | null>` dibungkus `cache()` dari `react`, dengan `notFound()` di halaman bila `null`.
- Halaman daftar berpagination yang page-nya di luar jangkauan membungkus pemanggilan dengan `orNotFound` (sumber melempar `AppError` `NOT_FOUND`, helper mengubahnya menjadi `notFound()`). Kegagalan sumber data lain dilempar ke `error.tsx`.
- Halaman komposit (beranda): kegagalan satu section tidak boleh menjatuhkan seluruh halaman. Setiap sumber backend dibungkus `orEmpty(nama, promise)` (`lib/services/query.ts`) di dalam `Promise.all`, yang mencatat error di server dan mengembalikan list kosong, juga bila sumbernya tidak menjawab dalam 5 detik. Jangan menulis `.catch` sendiri: `orEmpty` meneruskan sinyal internal Next.js dengan `unstable_rethrow`; tanpa itu build menyimpan beranda statis dengan section kosong.
- Baca publik dari backend memakai `serverClient()` (`lib/supabase/server.ts`) dan fungsi `lib/backend/content.ts` (`listPublicCompetitions`, `getPublicCompetitionBySlug`, dan sejenisnya).
- Tidak ada `generateStaticParams` yang membaca database, karena build CI tidak punya database.
- Client component menerima data lewat props dari Server Component, bukan memanggil service sendiri.

## 5. Mock data

- Hanya untuk domain yang belum punya fungsi backend publik. Kompetisi, prestasi, dan project tidak lagi punya mock; tes dan QA-nya memakai stub di bawah.
- Mock baru bertipe DTO, bukan tipe lokal: `UVICS_<DOMAIN>S: <Domain>[]` di `data/mock/<domain>s.ts`. Domain yang DTO-nya belum dipindah ke `types/` masih memakai `interface <Domain>Item` di file mock (lihat §10).
- Nilai mengikuti backend: kode enum database (`OPEN`, `NASIONAL`), tanggal `YYYY-MM-DD`, field nullable bernilai `null`, dan urutan array mengikuti urutan backend.
- Isinya nilai polos yang bisa diserialisasi: string, angka, boolean, array, object. Tidak ada fungsi, komponen ikon, atau `Date`, karena data dikirim dari Server ke Client Component.
- Mock hanya dibaca service. Batas ini dijaga `tests/unit/public-data-boundary.test.ts`; allowlist `KNOWN_DEBT` mencatat utang yang masih ada: delapan section beranda (#51) dan `/batch` (D30, #49). Entri dihapus saat file dimigrasikan; tes gagal bila entri usang. Tes e2e halaman publik yang harus berjalan di CI diberi nama berawalan `public navigation:`, karena CI hanya menjalankan `--grep 'guest routes|origin/method|public navigation'`.

### Stub PostgREST untuk e2e dan QA lokal

E2e dan pengecekan visual halaman yang sudah membaca backend memakai `tests/e2e/support/postgrest-stub.mjs`, bukan Supabase hosted. Stub hanya melayani `GET` tabel `competitions`, `achievements`, `projects` (filter `eq`, `order`, `offset`/`limit`) dan RPC `read_public_achievement_projects`; path lain dibalas 404 dan filter lain dibalas 400. Datanya di `tests/e2e/support/fixtures.mjs`: judul berawalan "Contoh:" (D22), dan tiap domain punya satu baris `DRAFT` serta baris dengan field nullable kosong. `tests/unit/postgrest-stub.test.ts` menjalankan query `lib/backend/content.ts` ke stub, sehingga fixture yang tertinggal dari kontrak langsung gagal.

Di CI stub dijalankan `playwright.config.ts`. Di lokal, jalankan di dua terminal PowerShell. `NEXT_PUBLIC_*` ditanam saat build, jadi nilainya dipasang di terminal yang sama untuk build dan start; `.env.local` tidak perlu diubah karena environment proses lebih diutamakan.

```powershell
node tests/e2e/support/postgrest-stub.mjs   # tambahkan --empty untuk state kosong
```

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321"
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_placeholder"
$env:APP_ORIGIN = "http://localhost:3000"
npm run build
npm run start
```

## 6. State UI

| State | Komponen (`components/ui/`) | Kapan |
| --- | --- | --- |
| Loading | `LoadingState`, `ListSkeleton` | `loading.tsx` memakai `<LoadingState className="pt-28" />` (`pt-28` menjaga indikator di bawah navbar fixed); fallback `<Suspense>`; `ListSkeleton` untuk grid kartu |
| Error | `ErrorState` | `error.tsx` (client component) menerima prop `retry`, bukan `reset`, dan meneruskannya ke `onRetry` |
| Empty | `EmptyState` | Request berhasil tanpa data, atau filter tanpa hasil. Beri ikon dan, bila ada filter aktif, aksi reset berupa `Button` ke daftar tanpa filter. Teks mengikuti spesifikasi §23 |
| Not found | `app/(public)/not-found.tsx` | Dipicu `notFound()` di page atau lewat `orNotFound`; satu halaman untuk seluruh `(public)` |
| Success | `SuccessState` | Hasil aksi pengguna (submit form), bukan hasil fetch |

Warna state memakai token `success` dan `error` dari `app/globals.css`.

**Soft 404.** Segment yang punya `loading.tsx` (saat ini `competitions`, `departments`, `organization`, `programs`, dan route group `(list)` milik `achievements`, `projects`, `events`, `news`) di-stream. Header HTTP sudah terkirim sebelum `notFound()` dipanggil, sehingga slug yang tidak ada atau page di luar jangkauan menghasilkan status 200 dengan UI not-found dan `<meta name="robots" content="noindex">` (dokumentasi Next.js, `loading.md` bagian "Status Codes"). Segment tanpa `loading.tsx` menghasilkan 404 sungguhan. Aturan: tambahkan `loading.tsx` hanya bila soft 404 diterima. Bila detail harus tetap 404 sungguhan, letakkan page daftar beserta `loading.tsx` dan `error.tsx` di route group `(list)`, sehingga `[slug]` tidak ikut di-stream.

## 7. Environment

Aplikasi full-stack Next.js; tidak ada API terpisah, jadi tidak ada `API_BASE_URL`. Variabel dibaca hanya lewat helper tervalidasi Zod:

| Helper | Variabel | Dipakai di |
| --- | --- | --- |
| `publicEnv()` di `lib/env/public.ts` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser dan server |
| `lib/env/server.ts` (`server-only`) | `APP_ORIGIN`, kunci Supabase server, Cloudinary, `RATE_LIMIT_NAMESPACE` | Server saja |

- Daftar lengkap di `.env.example`; salin ke `.env.local` untuk lokal.
- Jangan membaca `process.env` langsung di komponen. Variabel yang perlu sampai ke browser wajib berawalan `NEXT_PUBLIC_` dan tidak boleh berisi rahasia.
- Perbedaan lingkungan memakai `NODE_ENV` bawaan Next.js dan environment Vercel; tidak ada `APP_ENV` terpisah.

## 8. Query: filter dan pagination lewat URL

Filter dan halaman daftar hidup di URL supaya bisa dibagikan dan tombol back bekerja. Page membaca `searchParams` (tipe `SearchParams`, berupa `Promise` di versi Next.js ini) lalu meneruskan nilai tervalidasi ke service. Contoh filter tanpa pagination: `app/(public)/competitions/page.tsx` dan `CompetitionFilter`. Contoh daftar berpagination: `app/(public)/achievements/(list)/page.tsx`, `AchievementsExplorer`, dan `PortfolioFilter`.

| Parameter | Pembaca (`lib/services/query.ts`) | Aturan |
| --- | --- | --- |
| `page` | `readPage` | Bilangan bulat positif; selain itu menjadi 1. Hanya untuk halaman daftar berpagination |
| `search` | `readSearch` | Dirapikan, maksimal 100 karakter; kosong menjadi `undefined` |
| `status` | `readEnum(params, 'status', COMPETITION_STATUSES)` atau `PROJECT_STATUSES` | Harus termasuk daftar nilai; selain itu `undefined` (jatuh ke default, bukan error) |
| `level` | `readEnum(params, 'level', CONTENT_LEVELS)` | Kode `content_level`; `CONTENT_LEVELS` diekspor `types/portfolio.ts` |
| `category` | `readEnum(params, 'category', categories)` | Harus termasuk daftar dari service (`getCompetitionCategories`, `getAchievementFilterOptions`, `getProjectFilterOptions`); selain itu diabaikan. Di Prestasi dan Project, filter tidak ditampilkan bila data belum punya kategori |
| `year`, `ranking` | `readEnum(params, 'year', options.years)` | Sama seperti `category`: pilihan disusun dari data terbit |
| `featured` | tidak dibaca dari URL | Dipakai internal oleh page (mis. kompetisi unggulan), bukan filter pengguna |

- `page_size` adalah konstanta per halaman, tidak muncul di URL. Default service `DEFAULT_PAGE_SIZE` (20) menyamai default backend.
- Filter "Semua" berarti parameter dihilangkan. Jangan mengirim `status=ALL`.
- Href dibuat dengan `listHref(pathname, params)`: nilai kosong dan `page=1` dibuang, urutan key dipertahankan.
- Saat filter berubah, `page` tidak disertakan sehingga daftar kembali ke halaman 1. Pencarian di-debounce 300 ms dan memakai `router.replace` agar riwayat tidak penuh; contohnya `CompetitionFilter`.
- `Pagination` (`components/ui/Pagination.tsx`) punya dua mode: callback `onPageChange`, atau mode tautan `getHref`. Komponen ini tanpa `'use client'`, sehingga Server Component boleh meneruskan `getHref`.
- Service berpagination memotong dengan `paginate(items, page, page_size)`. Page di luar jangkauan melempar `AppError` `NOT_FOUND` (menyamai PostgREST `PGRST103`), dan page memakai `orNotFound`. Di segment dengan `loading.tsx` hasilnya soft 404 (lihat §6); tanpa `loading.tsx` menghasilkan 404 sungguhan.
- `/competitions` tidak berpagination: halaman ini memakai `getCompetitionBoard(filters)` yang mengelompokkan kompetisi per status (`COMPETITION_STATUS_ORDER`) dan mengurutkannya menurut tanggal. Backend belum bisa mengurutkan menurut tanggal, jadi service mengambil semua kompetisi publik sekali (maksimal 100) lalu menyaring dan mengurutkan di memori. Hitungan status untuk filter mengabaikan filter status tetapi mengikuti pencarian, tingkat, dan kategori. Bila data melewati 100, ganti dengan query per status (komentar `shortcut:` di service). Kartu "Deadline terdekat" hanya memilih kompetisi berstatus dibuka yang batas pendaftarannya belum lewat menurut tanggal WITA (`todayInWita`), karena status masih diubah manual ([T06](DECISIONS.md#d-isu-terbuka)). Keputusan tata letak ini tercatat sebagai [D23](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima).
- `/achievements` dan `/projects` ([D47](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)): `getAllAchievements` dan `getAllProjects` membaca semua baris terbit sekali per request (maksimal 100), lalu service menyaring, mengurutkan menurut tanggal, dan memotong 6 per halaman. Pilihan filter, statistik, dan unggulan dihitung dari hasil yang sama. Tautan halaman membawa anchor daftar (`#semua-prestasi`, `#semua-project`).

## 9. Tanggal dan label

- `formatDate`, `formatPeriod`, dan `getYear` (`lib/format/date.ts`) hanya menerima tanggal `YYYY-MM-DD`. `formatDate` melempar `RangeError` untuk datetime, karena `new Date()` pada zona waktu berbeda menggeser hari. Datetime berjam menunggu [T06](DECISIONS.md#d-isu-terbuka).
- Label tampilan hanya dari `lib/format/labels.ts`: `CONTENT_LEVEL_LABELS`, `COMPETITION_STATUS_LABELS`, `PROJECT_STATUS_LABELS`. `toOptions(labels)` mengubahnya menjadi opsi filter dengan urutan key yang sama.
- Satu kode punya satu label (keputusan PM untuk #24): badge dan filter memakai teks yang sama. Jangan membuat peta label lokal di komponen.
- Level memakai kode `content_level` ([D20](DECISIONS.md#b-keputusan-produk-dan-data-yang-diterima)); label dipetakan di sini, bukan di service.

## 10. Kontrak per domain

| Domain | DTO (lokasi sekarang) | Service | Sumber sekarang | Fungsi backend publik | Penghambat |
| --- | --- | --- | --- | --- | --- |
| Kompetisi | `Competition`, `CompetitionQuery`, `CompetitionBoard` di `types/competition.ts` | `getCompetitions`, `getCompetitionBySlug`, `getRelatedCompetitions`, `getCompetitionBoard`, `getCompetitionCategories` | backend | `listPublicCompetitions`, `getPublicCompetitionBySlug` | `poster` berupa URL Cloudinary atau `null` |
| Prestasi | `Achievement`, `AchievementWithRelations`, `AchievementQuery` di `types/portfolio.ts` | `getAchievements`, `getAllAchievements`, `getAchievementFilterOptions`, `getAchievementBySlug`, `getRelatedAchievements` | backend | `listPublicAchievements`, `getPublicAchievementBySlug` | `coverImage` berupa URL Cloudinary atau `null`; T09 |
| Project | `Project`, `ProjectWithRelations`, `ProjectDetail`, `ProjectQuery` di `types/portfolio.ts` | `getProjects`, `getAllProjects`, `getProjectFilterOptions`, `getProjectBySlug`, `getRelatedProjects` | backend | `listPublicProjects`, `getPublicProjectBySlug` | `coverImage` berupa URL Cloudinary atau `null`; T09 |
| Program | `PublicProgram` di `lib/services/programService.ts` (diturunkan dari `ProgramItem`) | `getPrograms`, `getProgramBySlug` | `data/mock/programs.ts` | belum ada | U05 / #30 |
| Department | `PublicDepartment` di `lib/services/departmentService.ts` (diturunkan dari `DepartmentItem`) | `getDepartments`, `getDepartmentBySlug` | `data/mock/departments.ts` | belum ada | U02 / #48 |
| Organisasi | `OrganizationPeriodItem` di `data/mock/organization.ts`; anggota `PublicMember` di `lib/backend/dto.ts` | `getOrganizationPeriods`, `getActivePeriod`, `getPeriodMembers` | `data/mock/organization.ts` | belum ada | U02 / #48 |
| Event | `PublicEvent`, `EventStatus`, `EventBoard` di `types/event.ts` | `getEventBoard`, `getEventBySlug`, `getRelatedEvents` | `data/mock/events.ts` (contoh berlabel, dipetakan dari `EventItem` lama) | belum ada (tabel `events` belum dibuat) | issue backend events/news belum ada; T06 |
| Berita | `NewsArticle`, `NewsQuery` di `types/news.ts` | `getNews`, `getNewsBySlug`, `getRelatedNews` | `data/mock/news.ts` (contoh berlabel, dipetakan dari `NewsItem` lama) | belum ada (tabel `posts` belum dibuat) | issue backend events/news belum ada |

Catatan: memindahkan DTO Program, Department, dan periode organisasi ke `types/` sebagai DTO eksplisit masih tertunda (#24 Task 6, setelah PR #62 di-merge atau ditutup).

Event dan Berita (#52): mock masih berbentuk `EventItem`/`NewsItem` karena `EventsSection` dan `NewsSection` beranda membacanya; service memetakannya ke DTO. Saat #51 memindahkan kedua section ke service, mock diubah ke bentuk DTO dan mapper dihapus. `startAt`/`endAt` event berupa ISO 8601 berzona dan ditampilkan lewat `toWitaDate`/`formatTimeRange` (WITA). Isi berita (`content`) sementara teks polos berparagraf sampai renderer Tiptap ada. Listing memakai `loading.tsx` di route group `(list)`, sehingga detail dengan slug tak dikenal tetap HTTP 404.

## 11. Migrasi mock ke backend

Contoh yang sudah selesai: kompetisi, prestasi, dan project (#26).

1. Tambah mapper `to<Domain>(row)` di `lib/services/contentMappers.ts` yang mengubah snake_case menjadi DTO, dengan tes dari baris contoh. Tipe barisnya diambil dari fungsi `listPublic*`. Hanya field DTO yang dipetakan, sehingga kolom lain tidak ikut ke payload halaman. Referensi media dipetakan dengan `publishedImageUrl` (`lib/media/published-image.ts`, #88); hasil `null` membuat komponen menampilkan placeholder.
2. Ganti isi service dengan `listPublic*(await serverClient(), query)`. Backend membaca nilai berbentuk GET, jadi boolean dikirim sebagai string (`String(query.featured)`); boolean ditolak `z.stringbool()` dengan `VALIDATION_ERROR`. Penyaringan atau urutan yang belum didukung backend dikerjakan di service atas maksimal 100 baris, dengan komentar `shortcut:`.
3. Detail memakai `orNull(getPublic*BySlug(...))`: `NOT_FOUND` menjadi `null`, kegagalan lain dilempar ke `error.tsx`.
4. Hapus `generateStaticParams`, tambah `error.tsx` dan `loading.tsx` (§6), lalu bungkus pemakaiannya di beranda dengan `orEmpty` (§4).
5. Tes service dan halaman membaca stub lewat `startStub()` atau `clientReplying()` dari `tests/stub-client.ts`; e2e memakai stub yang sama. Hapus file mock setelah `grep` membuktikan tidak ada pemakainya.

## 12. Modul admin CMS

Pola #27 (Halaman, Program, Pengaturan Website), dipakai ulang untuk modul admin CRUD berikutnya. Tata letak mengikuti konsep desain A: daftar berupa tabel ringkas, form di route terpisah.

| Bagian | Lokasi | Aturan |
| --- | --- | --- |
| Route | `app/admin/(protected)/<modul>/page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `loading.tsx` | Server Component. Data dibaca dengan `loadForAdmin(fn)` dari `lib/admin/server.ts`: sesi bukan admin diarahkan ke login, galat lain menjadi `ErrorState` dengan pesan `toFailure`. `NOT_FOUND` di halaman edit memanggil `notFound()` (`app/admin/(protected)/not-found.tsx`). |
| Mutasi | `app/admin/(protected)/<modul>/actions.ts` | Satu Server Action per mutasi lewat `mutate(path, run)`: memanggil fungsi domain `lib/backend/*` (requireAdmin, Zod, RPC ter-audit), `revalidatePath(path, "layout")`, lalu mengembalikan `OperationResult`. UI tidak pernah menampilkan teks provider. |
| Daftar | `components/admin/cms/CmsIndex.tsx` | Tab status dan pencarian lewat URL (`status`, `search`, dibaca dengan `readEnum`/`readSearch`). Pencarian memakai form GET biasa. Filter dijalankan di server atas hasil daftar admin (komentar `shortcut:` di `lib/admin/cms.ts`). |
| Aksi status | `CmsStatusAction`, `StatusActionButton`, `ConfirmDialog` | DRAFT: Terbitkan. PUBLISHED: Arsipkan (konfirmasi). ARCHIVED: Terbitkan ulang (konfirmasi). Sukses kembali ke URL yang sama dengan `notice`, yang ditampilkan `CmsBanner`. |
| Form | `PageForm`, `ProgramForm`, `SettingsForm`, `CmsFormShell`, `FormField` | React Hook Form + `zodResolver(skema, { error: cmsErrorMap })`. Galat server dipetakan `cmsFailureView`: pesan Indonesia per field dari `CMS_FIELD_MESSAGES`, `CONFLICT` saat simpan menjadi galat slug, selain itu banner. Input membawa `defaultValue` agar HTML server sudah terisi sebelum hidrasi. Pakai `useWatch`, bukan `watch()` (React Compiler). |
| Pengaturan | `lib/admin/settings.ts` | Hanya key yang berubah dikirim, karena setiap key ditulis ulang dan diaudit. Validasi klien mengikuti `read_public_settings()` (D03); ubah keduanya bersamaan. |
