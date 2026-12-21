import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { RegistrationIndex } from "@/components/admin/registrations/RegistrationIndex";
import { loadForAdmin } from "@/lib/admin/server";
import { registrationStatusSchema } from "@/lib/backend/membership";
import {
  listAdminRegistrations,
  listDepartmentOptions,
} from "@/lib/backend/registration-review";
import { readEnum, readPage, readSearch, type SearchParams } from "@/lib/services/query";

export const metadata: Metadata = {
  title: "Pendaftaran | UVICS Admin",
};

export default async function AdminRegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const status = readEnum(params, "status", registrationStatusSchema.options);
  const search = readSearch(params);
  const page = readPage(params);
  const [result, departments] = await Promise.all([
    loadForAdmin((client) => listAdminRegistrations(client, { status, search, page })),
    loadForAdmin(listDepartmentOptions),
  ]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Pendaftaran"
        description="Tinjau pendaftar dan jadikan yang diterima sebagai anggota UVICS."
      />
      <RegistrationIndex
        result={result}
        departments={departments.ok ? departments.data : []}
        status={status}
        search={search}
        page={page}
      />
    </div>
  );
}
