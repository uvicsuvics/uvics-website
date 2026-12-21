"use client";

import React, { useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { setAdminTheme } from "@/app/admin/actions";
import { Button } from "@/components/ui/Button";
import type { AdminTheme } from "@/lib/admin/theme";

const THEME_OPTIONS: Record<AdminTheme, { label: string; icon: LucideIcon; next: AdminTheme }> = {
  light: { label: "Terang", icon: Sun, next: "dark" },
  dark: { label: "Gelap", icon: Moon, next: "system" },
  system: { label: "Ikuti sistem", icon: Monitor, next: "light" },
};

/** Simpan preferensi tanpa melempar galat: kegagalan tidak boleh mengganti halaman admin dengan error boundary. */
export async function saveAdminTheme(theme: AdminTheme) {
  try {
    await setAdminTheme(theme);
  } catch {
    // Preferensi tampilan saja; UI tetap memakai tema yang dipilih sampai muat ulang.
  }
}

interface AdminThemeToggleProps {
  theme: AdminTheme;
}

/**
 * Tombol siklus tema admin: Terang, Gelap, Ikuti sistem.
 * Wrapper langsung diganti di browser, lalu cookie disimpan lewat Server Action.
 */
export function AdminThemeToggle({ theme: initialTheme }: AdminThemeToggleProps) {
  const [theme, setTheme] = useState(initialTheme);
  const [, startTransition] = useTransition();
  const reduceMotion = useReducedMotion();
  const { label, icon: Icon, next } = THEME_OPTIONS[theme];

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.currentTarget.closest("[data-admin-theme]")?.setAttribute("data-admin-theme", next);
    setTheme(next);
    startTransition(() => saveAdminTheme(next));
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleClick}
        aria-label={`Tema: ${label}. Ganti ke ${THEME_OPTIONS[next].label}`}
        title={`Tema: ${label}`}
        className="size-8 p-0! focus-visible:outline-2 focus-visible:outline-admin-focus"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={theme}
            className="inline-flex"
            initial={reduceMotion ? false : { rotate: -90, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            exit={reduceMotion ? { opacity: 1 } : { rotate: 90, opacity: 0 }}
            transition={{ duration: 0.15, ease: [0.4, 0, 0.2, 1] }}
          >
            <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </motion.span>
        </AnimatePresence>
      </Button>
      <span className="sr-only" aria-live="polite">{`Tema ${label}`}</span>
    </>
  );
}
