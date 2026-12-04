"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { Loader2, MoreHorizontal, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ActionMenuItem {
  key: string;
  label: string;
  icon?: LucideIcon;
  /** Item tautan; tanpa nilai, item berupa tombol yang memanggil `onSelect`. */
  href?: string;
  /** Dengan `href`: buka di tab baru. */
  newTab?: boolean;
  onSelect?: () => void;
  /** Aksi berisiko, diberi warna bahaya. */
  danger?: boolean;
  /** Mulai grup baru dengan garis pemisah di atasnya. */
  separated?: boolean;
  disabled?: boolean;
}

interface ActionMenuProps {
  /** Nama aksesibel tombol pemicu, mis. "Aksi untuk Tentang UVICS". */
  label: string;
  items: ActionMenuItem[];
  /** Aksi sedang berjalan: tombol pemicu menampilkan spinner dan `aria-busy`. */
  busy?: boolean;
  className?: string;
}

// Ruang minimum di bawah tombol sebelum menu dibuka ke atas.
const MENU_SPACE = 240;

const enabledItems = (menu: HTMLElement | null) =>
  Array.from(
    menu?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [],
  );
/** Fokus item ke-`index`, berputar di kedua ujung (-1 berarti item terakhir). */
const focusAt = (menu: HTMLElement | null, index: number) => {
  const list = enabledItems(menu);
  if (list.length) list[(index + list.length) % list.length].focus();
};

/**
 * Menu aksi (pola menu button WAI-ARIA): panah atas/bawah, Home/End, Escape menutup dan
 * mengembalikan fokus ke tombol, Tab dan klik di luar menutup. Item tetap ada di DOM saat
 * tertutup (`hidden`) agar fokus bisa langsung dipindahkan begitu menu dibuka.
 */
export function ActionMenu({ label, items, busy = false, className }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [upward, setUpward] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(0);
  const id = useId();

  const show = (index: number) => {
    const rect = triggerRef.current?.getBoundingClientRect();
    setUpward(
      !!rect &&
        window.innerHeight - rect.bottom < MENU_SPACE &&
        rect.top > MENU_SPACE,
    );
    focusOnOpen.current = index;
    setOpen(true);
  };
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    focusAt(menuRef.current, focusOnOpen.current);
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const onTriggerKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      show(event.key === "ArrowDown" ? 0 : -1);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const list = enabledItems(menuRef.current);
    const current = list.indexOf(document.activeElement as HTMLElement);
    const moves: Record<string, number> = {
      ArrowDown: current + 1,
      ArrowUp: current - 1,
      Home: 0,
      End: -1,
    };
    if (event.key in moves) {
      event.preventDefault();
      focusAt(menuRef.current, moves[event.key]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") setOpen(false);
  };

  const itemClass = (item: ActionMenuItem) =>
    cn(
      "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-admin-focus",
      item.danger
        ? "text-admin-danger hover:bg-admin-danger/10 focus:bg-admin-danger/10"
        : "text-admin-ink-soft hover:bg-admin-raised hover:text-admin-ink focus:bg-admin-raised focus:text-admin-ink",
      item.disabled && "pointer-events-none opacity-50",
    );

  return (
    <div ref={rootRef} className={cn("relative", open ? "z-30" : "z-10", className)}>
      <button
        ref={triggerRef}
        type="button"
        id={`${id}-trigger`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-busy={busy || undefined}
        onClick={() => (open ? close(false) : show(0))}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          "flex size-10 items-center justify-center rounded-lg text-admin-ink-muted transition-colors hover:bg-admin-raised hover:text-admin-ink focus-visible:outline-2 focus-visible:outline-admin-focus md:size-9",
          open && "bg-admin-raised text-admin-ink",
        )}
      >
        {busy ? (
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <MoreHorizontal aria-hidden="true" className="size-5" />
        )}
      </button>
      <div
        ref={menuRef}
        id={`${id}-menu`}
        role="menu"
        aria-labelledby={`${id}-trigger`}
        aria-orientation="vertical"
        hidden={!open}
        onKeyDown={onMenuKeyDown}
        className={cn(
          "absolute right-0 w-52 rounded-xl border border-admin-line bg-admin-panel p-1.5 shadow-lg",
          upward ? "bottom-full mb-1.5" : "top-full mt-1.5",
        )}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const content = (
            <>
              {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0" /> : null}
              {item.label}
            </>
          );
          return (
            <div key={item.key} role="none">
              {item.separated ? (
                <div role="separator" className="-mx-1.5 my-1.5 border-t border-admin-line-soft" />
              ) : null}
              {item.href ? (
                <Link
                  href={item.href}
                  role="menuitem"
                  tabIndex={-1}
                  className={itemClass(item)}
                  onClick={() => close(false)}
                  {...(item.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  aria-disabled={item.disabled || undefined}
                  className={itemClass(item)}
                  onClick={() => {
                    if (item.disabled) return;
                    // Fokus kembali ke tombol dulu agar dialog konfirmasi mengembalikan fokus ke sana.
                    close(true);
                    item.onSelect?.();
                  }}
                >
                  {content}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
