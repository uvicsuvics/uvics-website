"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { reviewRegistrationAction } from "@/app/admin/(protected)/registrations/actions";
import { CmsBanner } from "@/components/admin/cms/CmsBanner";
import { CmsSection } from "@/components/admin/cms/CmsFormShell";
import { CmsNotice, dismissNotice } from "@/components/admin/cms/CmsNotice";
import { ConfirmDialog } from "@/components/admin/cms/ConfirmDialog";
import { FormField } from "@/components/admin/cms/FormField";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { callAction } from "@/lib/admin/cms";
import {
  ADMIN_NOTES_MAX,
  reviewSteps,
  type RegistrationNotice,
  type ReviewStep,
} from "@/lib/admin/registrations";
import { formatDate, toWitaDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";

interface RegistrationReviewProps {
  registration: {
    id: string;
    full_name: string;
    status: string;
    admin_notes: string | null;
    accepted_at: string | null;
    rejected_at: string | null;
    converted_member_id: string | null;
  };
  notice?: string;
  /** Kartu konversi; ikut terkunci selama catatan belum disimpan. */
  children?: ReactNode;
}

function statusNote({
  status,
  accepted_at,
  rejected_at,
  converted_member_id,
}: RegistrationReviewProps["registration"]) {
  const on = (value: string | null) => (value ? ` ${formatDate(toWitaDate(value))}` : "");
  if (converted_member_id)
    return "Sudah menjadi anggota. Pendaftaran dan catatannya tidak bisa diubah lagi.";
  if (status === "ACCEPTED")
    return `Diterima${on(accepted_at)}. Lengkapi penempatan untuk menjadikannya anggota.`;
  if (status === "REJECTED")
    return `Ditolak${on(rejected_at)}. Keputusan ini final, tetapi catatan masih bisa diubah.`;
  if (status === "UNDER_REVIEW")
    return "Keputusan terima atau tolak bersifat final dan tidak bisa diubah lagi.";
  return "Pendaftaran baru. Mulai tinjau sebelum menerima atau menolak.";
}

/** Panel tinjauan: aksi status sesuai transisi backend, catatan admin, dan slot konversi. */
export function RegistrationReview({ registration, notice, children }: RegistrationReviewProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const saved = registration.admin_notes ?? "";
  const [base, setBase] = useState(saved);
  const [notes, setNotes] = useState(saved);
  // Catatan di server berubah (tersimpan, atau diubah admin lain): ikuti nilai terbaru.
  if (saved !== base) {
    setBase(saved);
    setNotes(saved);
  }
  const dirty = notes.trim() !== saved.trim();
  const steps = reviewSteps(registration);
  const rejection = steps.find((step) => step.confirm);

  const submit = (input: { status: string; admin_notes?: string }, next: RegistrationNotice) =>
    startTransition(async () => {
      setError("");
      const result = await callAction(() =>
        reviewRegistrationAction({ registration_id: registration.id, ...input }),
      );
      setConfirming(false);
      if (result.ok)
        return router.replace(`/admin/registrations/${registration.id}?notice=${next}`, {
          scroll: false,
        });
      dismissNotice();
      setError(result.error.message);
    });
  // Tanpa admin_notes: ubah status tidak pernah menyentuh catatan tersimpan.
  const apply = (step: ReviewStep) => submit({ status: step.status }, step.notice);

  return (
    <aside
      aria-label="Tinjauan pendaftaran"
      // Dengan form konversi panel lebih tinggi dari layar; sticky akan menyembunyikan tombolnya.
      className={cn("flex min-w-0 flex-col gap-5", !children && "lg:sticky lg:top-20")}
    >
      {error ? <CmsBanner tone="error">{error}</CmsBanner> : <CmsNotice message={notice} />}
      <CmsSection title="Tinjauan">
        <p className="text-sm text-admin-ink-muted">{statusNote(registration)}</p>
        {steps.length ? (
          <div className="flex gap-2 [&>button]:min-h-11 [&>button]:flex-1">
            {steps.map((step) => (
              <Button
                key={step.status}
                type="button"
                size="sm"
                variant={step.variant}
                disabled={pending || dirty}
                aria-busy={pending}
                onClick={() => (step.confirm ? setConfirming(true) : apply(step))}
              >
                {step.label}
              </Button>
            ))}
          </div>
        ) : null}
        {registration.converted_member_id ? (
          <div>
            <h3 className="text-sm font-semibold text-admin-ink">Catatan admin</h3>
            <p className="mt-1.5 text-sm break-words whitespace-pre-line text-admin-ink-soft">
              {saved || "Tidak ada catatan."}
            </p>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit({ status: registration.status, admin_notes: notes.trim() }, "notes");
            }}
            className="flex flex-col gap-3"
          >
            <FormField
              id="registration-notes"
              label="Catatan admin"
              hint="Hanya terlihat oleh admin. Kosongkan lalu simpan untuk menghapusnya."
              aside={`${notes.length}/${ADMIN_NOTES_MAX}`}
            >
              {(control) => (
                <Textarea
                  {...control}
                  rows={5}
                  maxLength={ADMIN_NOTES_MAX}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              )}
            </FormField>
            {dirty && (steps.length || children) ? (
              <p role="status" className="text-xs text-admin-ink-muted">
                Simpan catatan dulu sebelum melanjutkan.
              </p>
            ) : null}
            <Button
              type="submit"
              size="sm"
              variant="ghost"
              className="min-h-11 border border-admin-line-strong"
              disabled={pending || !dirty}
              aria-busy={pending}
            >
              Simpan catatan
            </Button>
          </form>
        )}
      </CmsSection>
      {children ? (
        // Setelah dikonversi catatan terkunci permanen, jadi catatan yang belum disimpan harus disimpan dulu.
        <fieldset disabled={pending || dirty} className="min-w-0">
          {children}
        </fieldset>
      ) : null}
      {rejection?.confirm ? (
        <ConfirmDialog
          open={confirming}
          title={rejection.confirm.title(registration.full_name)}
          description={rejection.confirm.description}
          confirmLabel={rejection.label}
          tone={rejection.confirm.tone}
          pending={pending}
          onConfirm={() => apply(rejection)}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </aside>
  );
}
