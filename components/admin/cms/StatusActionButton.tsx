"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { callAction, statusAction, type CmsNoun } from "@/lib/admin/cms";
import type { OperationResult } from "@/lib/backend/errors";
import type { ContentStatus } from "@/types/cms";
import { dismissNotice } from "./CmsNotice";
import { ConfirmDialog } from "./ConfirmDialog";

export interface StatusActionProps {
  status: ContentStatus;
  noun: CmsNoun;
  title: string;
  /** Server Action terbit atau arsip yang sudah di-bind ke id entri. */
  action: () => Promise<OperationResult<null>>;
  /** Tujuan setelah sukses, membawa parameter `notice`. */
  successHref: string;
}

/**
 * Jalankan aksi status (terbit, arsip, terbit ulang): minta konfirmasi bila berisiko,
 * lalu pindah ke `successHref` atau simpan pesan galat. `dialog` wajib dirender pemanggil.
 */
export function useStatusAction({
  status,
  noun,
  title,
  action,
  successHref,
}: StatusActionProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const plan = statusAction(status, noun, title);

  const run = () =>
    startTransition(async () => {
      setError("");
      const result = await callAction(action);
      setOpen(false);
      if (result.ok) return router.replace(successHref, { scroll: false });
      dismissNotice();
      setError(result.error.message);
    });

  return {
    plan,
    pending,
    error,
    request: () => (plan.confirm ? setOpen(true) : run()),
    dialog: plan.confirm ? (
      <ConfirmDialog
        open={open}
        {...plan.confirm}
        pending={pending}
        onConfirm={run}
        onCancel={() => setOpen(false)}
      />
    ) : null,
  };
}

/** Tombol aksi status dengan konfirmasi bila berisiko (panel status halaman edit). */
export function StatusActionButton(props: StatusActionProps) {
  const { plan, pending, error, request, dialog } = useStatusAction(props);
  return (
    <>
      <Button
        type="button"
        size="sm"
        // Netral di panel; warna merah hanya di dialog konfirmasi arsip.
        variant="ghost"
        className="border border-admin-line-strong"
        aria-label={`${plan.label} ${props.title}`}
        disabled={pending}
        aria-busy={pending}
        onClick={request}
      >
        {plan.label}
      </Button>
      {error ? (
        <p role="alert" className="basis-full text-xs text-admin-danger">
          {error}
        </p>
      ) : null}
      {dialog}
    </>
  );
}
