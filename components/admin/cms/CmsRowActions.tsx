"use client";

import { Archive, ExternalLink, Pencil, RotateCcw, Send } from "lucide-react";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { useStatusAction, type StatusActionProps } from "./StatusActionButton";

interface CmsRowActionsProps extends StatusActionProps {
  editHref: string;
  /** Alamat di website; hanya untuk entri Terbit yang punya route publik. */
  publicHref?: string;
}

/**
 * Menu aksi satu baris daftar CMS: Edit, Lihat di website, lalu aksi status di grup terpisah.
 * Dirender sebagai dua anak grid baris: tombol menu dan galat selebar baris.
 */
export function CmsRowActions({ editHref, publicHref, ...props }: CmsRowActionsProps) {
  const { plan, pending, error, request, dialog } = useStatusAction(props);
  const StatusIcon =
    plan.kind === "archive" ? Archive : props.status === "ARCHIVED" ? RotateCcw : Send;
  return (
    <>
      <ActionMenu
        label={`Aksi untuk ${props.title}`}
        busy={pending}
        className="justify-self-end md:order-last"
        items={[
          { key: "edit", label: "Edit", icon: Pencil, href: editHref },
          ...(publicHref
            ? [{ key: "view", label: "Lihat di website", icon: ExternalLink, href: publicHref, newTab: true }]
            : []),
          {
            key: "status",
            label: plan.label,
            icon: StatusIcon,
            onSelect: request,
            danger: plan.kind === "archive",
            separated: true,
            disabled: pending,
          },
        ]}
      />
      {error ? (
        <p role="alert" className="col-span-full text-xs text-admin-danger md:order-last">
          {error}
        </p>
      ) : null}
      {dialog}
    </>
  );
}
