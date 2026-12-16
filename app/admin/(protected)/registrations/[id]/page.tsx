import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { BackLink } from "@/components/admin/cms/BackLink";
import { CmsBanner } from "@/components/admin/cms/CmsBanner";
import { CmsSection } from "@/components/admin/cms/CmsFormShell";
import { ConversionForm } from "@/components/admin/registrations/ConversionForm";
import { RegistrationReview } from "@/components/admin/registrations/RegistrationReview";
import { RegistrationStatusBadge } from "@/components/admin/registrations/RegistrationStatusBadge";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  departmentName,
  isConvertible,
  REGISTRATION_NOTICES,
  registrationNotice,
} from "@/lib/admin/registrations";
import { loadForAdmin } from "@/lib/admin/server";
import {
  getAdminRegistrationById,
  listDepartmentOptions,
  listPlacementOptions,
} from "@/lib/backend/registration-review";
import { formatDateTime } from "@/lib/format/date";
import { readEnum, type SearchParams } from "@/lib/services/query";

export const metadata: Metadata = {
  title: "Detail Pendaftaran | UVICS Admin",
};

interface RegistrationDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}

export default async function RegistrationDetailPage({
  params,
  searchParams,
}: RegistrationDetailPageProps) {
  const { id } = await params;
  const notice = registrationNotice(readEnum(await searchParams, "notice", REGISTRATION_NOTICES));
  const [result, departmentResult] = await Promise.all([
    loadForAdmin((client) => getAdminRegistrationById(client, id)),
    loadForAdmin(listDepartmentOptions),
  ]);
  if (!result.ok && result.error.code === "NOT_FOUND") notFound();
  if (!result.ok)
    return (
      <div className="space-y-6">
        <BackLink href="/admin/registrations">Daftar pendaftaran</BackLink>
        <AdminPageHeader title="Detail pendaftaran" />
        <ErrorState title="Pendaftaran belum bisa dimuat" message={result.error.message} />
      </div>
    );

  const registration = result.data;
  const departments = departmentResult.ok ? departmentResult.data : [];
  const placement = isConvertible(registration) ? await loadForAdmin(listPlacementOptions) : null;

  return (
    <div className="space-y-6">
      <BackLink href="/admin/registrations">Daftar pendaftaran</BackLink>
      <AdminPageHeader
        title={registration.full_name}
        description={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <RegistrationStatusBadge status={registration.status} />
            <span>{`Dikirim ${formatDateTime(registration.submitted_at)}`}</span>
          </div>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <CmsSection title="Identitas dan kontak">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Detail label="NIM">{registration.nim}</Detail>
              <Detail label="Angkatan">{registration.batch}</Detail>
              <Detail label="Fakultas">{registration.faculty}</Detail>
              <Detail label="Program studi">{registration.study_program}</Detail>
              <Detail label="Email">
                <DetailLink href={`mailto:${registration.email}`}>{registration.email}</DetailLink>
              </Detail>
              <Detail label="Telepon">
                <DetailLink href={`tel:${registration.phone}`}>{registration.phone}</DetailLink>
              </Detail>
              <Detail label="Persetujuan data">
                {registration.consent_at && formatDateTime(registration.consent_at)}
              </Detail>
            </dl>
          </CmsSection>
          <CmsSection title="Jawaban pendaftar">
            <dl className="grid gap-5">
              <Detail label="Departemen pilihan">
                {departmentName(departments, registration.preferred_department_id)}
              </Detail>
              <Detail label="Motivasi">{registration.motivation}</Detail>
              <Detail label="Keahlian">{registration.skills}</Detail>
              <Detail label="Pengalaman">{registration.experience}</Detail>
              <Detail label="Portofolio">
                {registration.portfolio_url && (
                  <DetailLink href={registration.portfolio_url} external>
                    {registration.portfolio_url}
                  </DetailLink>
                )}
              </Detail>
            </dl>
          </CmsSection>
        </div>
        <RegistrationReview
          // Hanya kolom yang dipakai panel yang dikirim ke komponen klien.
          registration={{
            id: registration.id,
            full_name: registration.full_name,
            status: registration.status,
            admin_notes: registration.admin_notes,
            accepted_at: registration.accepted_at,
            rejected_at: registration.rejected_at,
            converted_member_id: registration.converted_member_id,
          }}
          notice={notice}
        >
          {placement ? (
            <CmsSection
              title="Jadikan anggota"
              description="Data pendaftar disalin menjadi anggota aktif."
            >
              {!placement.ok || !departmentResult.ok ? (
                <CmsBanner tone="error">
                  Pilihan penempatan belum bisa dimuat. Muat ulang halaman untuk mencoba lagi.
                </CmsBanner>
              ) : !placement.data.periods.length ? (
                <EmptyOption>Belum ada periode yang aktif atau akan datang.</EmptyOption>
              ) : !placement.data.positions.length ? (
                <EmptyOption>Belum ada posisi yang aktif.</EmptyOption>
              ) : (
                <ConversionForm
                  registration={{
                    id: registration.id,
                    full_name: registration.full_name,
                    preferred_department_id: registration.preferred_department_id,
                  }}
                  placement={placement.data}
                  departments={departments}
                />
              )}
            </CmsSection>
          ) : null}
        </RegistrationReview>
      </div>
    </div>
  );
}

function EmptyOption({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm text-admin-ink-muted">
      {children} Pendaftar bisa dijadikan anggota setelah datanya tersedia.
    </p>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-admin-ink-subtle">{label}</dt>
      <dd className="mt-1 text-sm leading-relaxed break-words whitespace-pre-line text-admin-ink">
        {children || <span className="text-admin-ink-subtle">Tidak diisi</span>}
      </dd>
    </div>
  );
}

function DetailLink({
  href,
  external = false,
  children,
}: {
  href: string;
  external?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="font-medium text-admin-brand-ink underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-admin-focus"
    >
      {children}
    </a>
  );
}
