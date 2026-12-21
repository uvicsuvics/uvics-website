import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AuditLogIndex } from "@/components/admin/audit/AuditLogIndex";
import { loadForAdmin } from "@/lib/admin/server";
import { listAuditLogs } from "@/lib/backend/audit-logs";
import { readPage, type SearchParams } from "@/lib/services/query";

const TITLE = "Log Audit";
const DESCRIPTION = "Riwayat aktivitas admin, terbaru lebih dulu. Waktu ditampilkan dalam WITA.";

export const metadata: Metadata = {
  title: `${TITLE} | UVICS Admin`,
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Menampilkan riwayat aktivitas admin sesuai filter di URL. */
export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filter = {
    action: first(params.action),
    entity_type: first(params.entity_type),
    from: first(params.from),
    to: first(params.to),
  };
  const page = readPage(params);
  const result = await loadForAdmin((client) => listAuditLogs(client, { ...filter, page }));

  return (
    <div className="space-y-6">
      <AdminPageHeader title={TITLE} description={DESCRIPTION} />
      <AuditLogIndex result={result} filter={filter} page={page} />
    </div>
  );
}
