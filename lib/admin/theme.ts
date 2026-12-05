export const ADMIN_THEMES = ["light", "dark", "system"] as const;
export type AdminTheme = (typeof ADMIN_THEMES)[number];
export const ADMIN_THEME_COOKIE = "uvics-admin-theme";

/** Nilai cookie yang tidak dikenal dianggap `system`. */
export function parseAdminTheme(value: unknown): AdminTheme {
  return ADMIN_THEMES.find((theme) => theme === value) ?? "system";
}
