import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`public navigation, images and batch query state at ${width}px`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Uvics Logo" })).toBeVisible();
    if (width < 1024) {
      const toggle = page.getByRole("button", { name: "Buka navigasi" });
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("#mobile-navigation")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("#mobile-navigation")).toHaveCount(0);
      await expect(toggle).toBeFocused();
    }
    const primaryCta = page.getByRole("link", { name: "Jelajahi Profil Kami" });
    const secondaryCta = page.getByRole("link", { name: "Gabung UVICS" });
    await expect(primaryCta).toBeVisible();
    await expect(primaryCta).toHaveAttribute("href", "#about");
    await expect(secondaryCta).toBeVisible();
    await expect(secondaryCta).toHaveAttribute("href", "/join");

    await page.locator("#about").scrollIntoViewIfNeeded();
    await expect(page.locator("#about")).toBeVisible();
    const aboutBtn = page.getByRole("link", { name: "Lihat Prestasi Kami" });
    await expect(aboutBtn).toBeVisible();
    await expect(aboutBtn).toHaveAttribute("href", "/achievements");

    const aboutImage = page.locator('img[alt="Uvics team collaboration"]').first();
    await expect(aboutImage).toBeVisible();
    await expect
      .poll(() =>
        aboutImage.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: `.runtime/homepage-${width}.png` });

    await page.goto("/batch?year=2024");
    await expect(
      page.getByText("Chapter 2024", { exact: false }),
    ).toBeVisible();
    const all = page.getByRole("button", { name: "Semua Bidang", exact: true });
    await all.locator("..").getByRole("button").nth(1).click();
    await expect(all).toHaveAttribute("aria-pressed", "false");
    // History API memicu perubahan search params tanpa remount seluruh halaman.
    await page.evaluate(() =>
      window.history.pushState(null, "", "/batch?year=2023"),
    );
    await expect(
      page.getByText("Chapter 2023", { exact: false }),
    ).toBeVisible();
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await page.goBack();
    await expect(
      page.getByText("Chapter 2024", { exact: false }),
    ).toBeVisible();
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect
      .poll(() =>
        page.evaluate(() =>
          Array.from(document.images)
            .filter(
              (image) =>
                image.getBoundingClientRect().top < innerHeight &&
                image.getBoundingClientRect().bottom > 0,
            )
            .every((image) => image.complete && image.naturalWidth > 0),
        ),
      )
      .toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: `.runtime/batch-${width}.png` });
    expect(errors).toEqual([]);
  });
}

const PROFILE_PAGES = [
  { path: "/about", title: "Tentang UVICS" },
  { path: "/vision-mission", title: "Visi & Misi | UVICS" },
  { path: "/programs", title: "Program | UVICS" },
  { path: "/programs/mentor-community", title: "Mentor Community | Program UVICS" },
  { path: "/departments", title: "Departemen | UVICS" },
  { path: "/departments/web-development", title: "Web Development | Departemen UVICS" },
  { path: "/organization", title: "Struktur Organisasi | UVICS" },
  { path: "/achievements", title: "Prestasi | UVICS" },
  {
    path: "/achievements/contoh-juara-hackathon",
    title: "Contoh: Juara 1 Hackathon Nasional | Prestasi UVICS",
  },
  { path: "/competitions", title: "Kompetisi & Kejuaraan | UVICS UNKLAB" },
  {
    path: "/competitions/contoh-hackathon-nasional",
    title: "Contoh: Hackathon Nasional Mahasiswa | Kompetisi UVICS UNKLAB",
  },
  { path: "/events", title: "Event | UVICS" },
  { path: "/events/contoh-webinar-uvics-vibes", title: "Contoh: Webinar UVICS Vibes | Event UVICS" },
  { path: "/news", title: "Berita | UVICS" },
  {
    path: "/news/contoh-rangkuman-webinar-uvics-vibes",
    title: "Contoh: Rangkuman Webinar UVICS Vibes | Berita UVICS",
  },
  { path: "/projects", title: "Project | UVICS" },
  {
    path: "/projects/contoh-portal-kegiatan",
    title: "Contoh: Portal Kegiatan Mahasiswa | Project UVICS",
  },
];

for (const { path, title } of PROFILE_PAGES) {
  for (const width of [390, 1280]) {
    test(`${path} keeps its hero below the fixed navbar at ${width}px`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      await expect(page).toHaveTitle(title);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      const navBottom = await page
        .locator("header, nav")
        .first()
        .evaluate((element) => element.getBoundingClientRect().bottom);
      // Teks pertama hero (badge/eyebrow) yang dulu tertutup navbar fixed.
      const firstText = page.locator("main").locator("h1, p, span").first();
      expect((await firstText.boundingBox())?.y).toBeGreaterThan(navBottom);
      await expect(page.locator('a[href="/vision-mission"]').first()).toBeAttached();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      expect(errors).toEqual([]);
    });
  }
}

test("public navigation: /join shows closed registration when settings are unavailable", async ({
  page,
}) => {
  await page.goto("/join");
  await expect(
    page.getByRole("heading", { level: 1, name: "Join UVICS" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Pendaftaran sedang ditutup. Ikuti media sosial UVICS untuk informasi rekrutmen berikutnya.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "NIM" })).toHaveCount(0);
});

test("public navigation: /competitions keeps filter state in the URL", async ({ page }) => {
  await page.goto("/competitions?level=NASIONAL");
  const search = page.getByRole("textbox", { name: "Cari kompetisi atau penyelenggara" });
  await search.pressSequentially("hack", { delay: 20 });
  await expect(page).toHaveURL(/search=hack(?!athon)/);
  await search.pressSequentially("athon", { delay: 20 });
  await expect(search).toHaveValue("hackathon");
  await expect(page).toHaveURL(/search=hackathon/);
  await expect(page).toHaveURL(/level=NASIONAL/);
  await page.getByRole("radio", { name: /Pendaftaran Dibuka/ }).check();
  await expect(page).toHaveURL(/status=OPEN/);
  await expect(search).toHaveValue("hackathon");
  await expect(page.getByRole("heading", { level: 2, name: "Pendaftaran Dibuka" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Segera Dibuka" })).toHaveCount(0);
  expect((await page.goto("/competitions?status=foo&level=bar&category=zzz"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 2, name: "Pendaftaran Dibuka" })).toBeVisible();
});

test("public navigation: competition listing opens a published detail from the backend", async ({ page }) => {
  await page.goto("/competitions");
  await expect(page.getByRole("link", { name: "Contoh: Draf Kompetisi" })).toHaveCount(0);
  await page.getByRole("link", { name: "Lihat detail Contoh: Hackathon Nasional Mahasiswa" }).click();
  await expect(page).toHaveURL(/\/competitions\/contoh-hackathon-nasional$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Contoh: Hackathon Nasional Mahasiswa" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Daftar Sekarang" })).toHaveAttribute(
    "href",
    "https://example.com/hackathon-nasional/daftar",
  );
  await expect(page.getByRole("heading", { level: 2, name: "Kompetisi terkait" })).toBeVisible();

  // Semua field opsional kosong.
  await page.goto("/competitions/contoh-kompetisi-tanpa-detail");
  await expect(page.getByRole("heading", { level: 1, name: "Contoh: Kompetisi Tanpa Detail" })).toBeVisible();
});

test("public navigation: unknown and draft competitions render the public not-found page", async ({ page }) => {
  for (const slug of ["tidak-ada", "contoh-draf-kompetisi"]) {
    // Status is a streamed 200 because competitions/loading.tsx exists; noindex marks the not-found.
    await page.goto(`/competitions/${slug}`);
    await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
    await expect(page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(page.locator('a[href="/vision-mission"]').first()).toBeAttached();
  }
});

test("public navigation: achievement filters and pages live in the URL and open a detail", async ({ page }) => {
  await page.goto("/achievements?page=2");
  const list = page.locator("#semua-prestasi");
  await expect(list.getByRole("heading", { level: 3 })).toHaveCount(1);
  // Mengganti filter kembali ke halaman 1; filter berikutnya mempertahankan filter sebelumnya.
  await list.getByLabel("Tahun").selectOption("2025");
  await expect(page).toHaveURL(/\/achievements\?year=2025$/);
  await list.getByLabel("Kategori").selectOption("Hackathon");
  await expect(page).toHaveURL(/\/achievements\?year=2025&category=Hackathon$/);
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByRole("heading", { level: 3, name: "Contoh: Juara 2 Lomba Internal" })).toBeVisible();

  await list.getByLabel("Level Kompetisi").selectOption("INTERNASIONAL");
  await expect(list.getByText("Belum ada prestasi untuk filter yang dipilih.")).toBeVisible();
  await list.getByRole("link", { name: "Reset filter" }).click();
  await expect(page).toHaveURL(/\/achievements#semua-prestasi$/);
  await expect(list.getByLabel("Tahun")).toHaveValue("");

  // Dua pilihan berturut-turut tanpa menunggu navigasi: keduanya harus terbawa.
  await list.getByLabel("Tahun").selectOption("2025");
  await list.getByLabel("Ranking").selectOption("Juara 1");
  await expect(page).toHaveURL(/\/achievements\?year=2025&ranking=Juara(\+|%20)1$/);
  await list.getByRole("button", { name: "Reset filter" }).click();
  await expect(page).toHaveURL(/\/achievements$/);
  await expect(list.getByRole("heading", { level: 3 })).toHaveCount(6);

  await list.getByRole("link", { name: /Contoh: Juara 1 Hackathon Nasional/ }).click();
  await expect(page).toHaveURL(/\/achievements\/contoh-juara-hackathon$/);
  await expect(page.getByRole("heading", { level: 1, name: "Contoh: Juara 1 Hackathon Nasional" })).toBeVisible();
  await expect(page.locator('a[href="/projects/contoh-portal-kegiatan"]').first()).toBeVisible();
});

test("public navigation: project filters and pages live in the URL and open a detail", async ({ page }) => {
  await page.goto("/projects");
  const list = page.locator("#semua-project");
  await list.getByRole("navigation", { name: "Navigasi halaman project" }).getByRole("link", { name: /2/ }).first().click();
  await expect(page).toHaveURL(/\/projects\?page=2#semua-project$/);
  await expect(list.getByRole("heading", { level: 3 })).toHaveCount(1);
  await list.getByLabel("Status").selectOption("COMPLETED");
  await expect(page).toHaveURL(/\/projects\?status=COMPLETED$/);
  await list.getByRole("link", { name: /Contoh: Portal Kegiatan Mahasiswa/ }).click();
  await expect(page).toHaveURL(/\/projects\/contoh-portal-kegiatan$/);
  await expect(page.locator('a[href="/achievements/contoh-juara-hackathon"]').first()).toBeVisible();
});

test("public navigation: unknown and draft achievement and project return a real 404", async ({ page }) => {
  for (const path of [
    "/achievements/tidak-ada",
    "/achievements/contoh-draf-prestasi",
    "/projects/tidak-ada",
    "/projects/contoh-draf-project",
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" })).toBeVisible();
  }
});

test("public navigation: achievement and project listings tolerate bad params and reject missing pages", async ({ page }) => {
  for (const path of ["/achievements", "/projects"]) {
    expect((await page.goto(`${path}?page=abc&year=abc&category=zzz&status=zzz&level=zzz`))?.status()).toBe(200);
    await expect(page.getByRole("link", { name: "Reset filter" })).toHaveCount(0);
    await expect(page.locator("section[id^=semua-] li h3")).toHaveCount(6);
    // Listing memakai loading.tsx, jadi halaman di luar total menjadi not-found ber-noindex (streamed 200).
    await page.goto(`${path}?page=99`);
    await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
    await expect(page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" })).toBeVisible();
  }
});

test("public navigation: public HTML and RSC payloads carry no private fields or drafts", async ({ request }) => {
  const PRIVATE = /member_?id|project_?id|publication_?status|certificate_?file|contoh-draf|Contoh: Draf|00000000-0000-4000-8000-00000000(2|9)001/i;
  for (const path of [
    "/",
    "/competitions",
    "/competitions/contoh-hackathon-nasional",
    "/achievements",
    "/achievements/contoh-juara-hackathon",
    "/achievements/contoh-juara-desain",
    "/projects",
    "/projects/contoh-portal-kegiatan",
  ]) {
    for (const headers of [undefined, { RSC: "1" }]) {
      const response = await request.get(path, { headers });
      expect(response.ok()).toBe(true);
      const body = await response.text();
      expect(body).toContain("Contoh: ");
      expect(PRIVATE.exec(body)?.[0], `${path} ${JSON.stringify(headers)}`).toBeUndefined();
    }
  }
});

test("public navigation: unknown event and news slugs return a real 404", async ({ page }) => {
  for (const path of ["/events/tidak-ada", "/news/tidak-ada"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" })).toBeVisible();
  }
});

test("public navigation: events and news listings handle page and search params", async ({ page }) => {
  expect((await page.goto("/events?page=abc"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 2, name: "Akan datang" })).toBeVisible();
  // Listing memakai loading.tsx, jadi halaman di luar total menjadi not-found ber-noindex (streamed 200).
  await page.goto("/news?page=99");
  await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
  await expect(page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" })).toBeVisible();

  await page.goto("/news");
  await page.getByRole("searchbox", { name: "Cari berita" }).fill("devhub");
  await page.getByRole("button", { name: "Cari" }).click();
  await expect(page).toHaveURL(/\/news\?search=devhub/);
  await expect(page.getByRole("link", { name: "Contoh: Catatan Kelas DevHub" })).toBeVisible();
});

test("public navigation: /blog redirects to /news", async ({ page, request }) => {
  const response = await request.get("/blog/contoh-catatan-kelas-devhub", { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toMatch(/\/news\/contoh-catatan-kelas-devhub$/);
  await page.goto("/blog");
  await expect(page).toHaveURL(/\/news$/);
});

test("public navigation: homepage event and news links open their detail pages", async ({ page, request }) => {
  await page.goto("/");
  for (const prefix of ["/events/", "/news/"]) {
    const href = await page.locator(`main a[href^="${prefix}"]`).first().getAttribute("href");
    expect(href).toBeTruthy();
    expect((await request.get(href!)).status()).toBe(200);
  }
});
