import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookieJar } = vi.hoisted(() => ({
  cookieJar: { get: vi.fn(), set: vi.fn() },
}));
vi.mock("next/headers", () => ({
  cookies: async () => cookieJar,
  headers: async () => new Headers(),
}));
vi.mock("@/lib/supabase/server", () => ({ serverClient: async () => ({}) }));
vi.mock("@/lib/auth/page", () => ({ requirePageAdmin: async () => ({ name: "Dion Admin" }) }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/dashboard",
  redirect: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AdminLayout from "@/app/admin/(protected)/layout";
import { setAdminTheme } from "@/app/admin/actions";
import { AdminThemeToggle, saveAdminTheme } from "@/components/admin/AdminThemeToggle";
import { ADMIN_THEME_COOKIE, parseAdminTheme } from "@/lib/admin/theme";

beforeEach(() => {
  cookieJar.get.mockReset();
  cookieJar.set.mockReset();
});

describe("parseAdminTheme", () => {
  it.each([undefined, "", "x", "DARK", " dark"])("treats %j as system", (value) => {
    expect(parseAdminTheme(value)).toBe("system");
  });

  it.each(["light", "dark", "system"] as const)("keeps %s", (value) => {
    expect(parseAdminTheme(value)).toBe(value);
  });
});

describe("setAdminTheme", () => {
  it("stores a valid theme in an admin-scoped cookie for one year", async () => {
    await setAdminTheme("dark");
    expect(cookieJar.set).toHaveBeenCalledWith(ADMIN_THEME_COOKIE, "dark", {
      path: "/admin",
      sameSite: "lax",
      httpOnly: true,
      secure: false,
      maxAge: 60 * 60 * 24 * 365,
    });
  });

  it.each([undefined, "", "blue", 1, { theme: "dark" }])("ignores invalid input %j", async (value) => {
    await setAdminTheme(value);
    expect(cookieJar.set).not.toHaveBeenCalled();
  });
});

describe("admin layout", () => {
  async function renderLayout(cookie: string | undefined) {
    cookieJar.get.mockImplementation((name: string) =>
      name === ADMIN_THEME_COOKIE && cookie !== undefined ? { name, value: cookie } : undefined,
    );
    return renderToStaticMarkup(await AdminLayout({ children: createElement("p", null, "isi") }));
  }

  it.each([
    ["light", "light"],
    ["dark", "dark"],
    ["system", "system"],
    [undefined, "system"],
    ["neon", "system"],
  ])("cookie %j sets data-admin-theme=%s on the wrapper", async (cookie, expected) => {
    const html = await renderLayout(cookie);
    expect(html.match(/data-admin-theme="(\w+)"/g)).toEqual([`data-admin-theme="${expected}"`]);
    expect(html).toContain("<p>isi</p>");
  });
});

describe("AdminThemeToggle", () => {
  it.each([
    ["light", "Tema: Terang. Ganti ke Gelap", "lucide-sun"],
    ["dark", "Tema: Gelap. Ganti ke Ikuti sistem", "lucide-moon"],
    ["system", "Tema: Ikuti sistem. Ganti ke Terang", "lucide-monitor"],
  ] as const)("renders the %s state with its label and icon", (theme, label, icon) => {
    const html = renderToStaticMarkup(createElement(AdminThemeToggle, { theme }));
    expect(html).toContain(`aria-label="${label}"`);
    expect(html).toContain(icon);
    expect(html).toMatch(/aria-live="polite"[^>]*>Tema /);
  });

  it("keeps the UI alive when saving the preference fails", async () => {
    cookieJar.set.mockImplementation(() => {
      throw new Error("network");
    });
    await expect(saveAdminTheme("dark")).resolves.toBeUndefined();
    expect(cookieJar.set).toHaveBeenCalledOnce();
  });

  it("is rendered in the topbar with the theme from the cookie", async () => {
    cookieJar.get.mockReturnValue({ name: ADMIN_THEME_COOKIE, value: "dark" });
    const html = renderToStaticMarkup(await AdminLayout({ children: null }));
    expect(html).toContain('aria-label="Tema: Gelap. Ganti ke Ikuti sistem"');
  });
});
