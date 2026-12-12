import React from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { AdminMobileNav } from "./AdminMobileNav";
import { AdminSidebarToggle } from "./AdminSidebar";
import { AdminBreadcrumb } from "./AdminBreadcrumb";
import { AdminUserDropdown } from "./AdminUserDropdown";
import { AdminThemeToggle } from "./AdminThemeToggle";
import type { AdminTheme } from "@/lib/admin/theme";

interface AdminTopbarProps {
  adminName: string;
  theme: AdminTheme;
}

export function AdminTopbar({ adminName, theme }: AdminTopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 w-full items-center justify-between border-b border-admin-line bg-admin-panel dark:bg-admin-canvas px-3 sm:px-6">
      {/* Left: Sidebar Toggle (desktop) / Drawer (mobile) & Dynamic Breadcrumb */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <AdminSidebarToggle />
        <AdminMobileNav />
        <AdminBreadcrumb />
      </div>

      {/* Right: Quick actions & Admin Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        {/* Lihat Website (Desktop/Tablet) */}
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-admin-ink-subtle transition-colors hover:text-admin-brand-ink focus-visible:outline-2 focus-visible:outline-admin-focus"
        >
          <span>Lihat Website</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <div className="hidden sm:block h-4 w-px bg-admin-line" aria-hidden="true" />

        <AdminThemeToggle theme={theme} />

        {/* Profile Dropdown with embedded Logout */}
        <AdminUserDropdown adminName={adminName} />
      </div>
    </header>
  );
}
