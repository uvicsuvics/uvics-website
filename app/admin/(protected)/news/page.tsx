import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { CmsIndex } from "@/components/admin/cms/CmsIndex";
import { CmsNotice } from "@/components/admin/cms/CmsNotice";
import { NewsNotConnected } from "@/components/admin/cms/NewsNotConnected";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { CMS_NOTICES, noticeMessage } from "@/lib/admin/cms";
import { isNewsConnected, listAdminNews } from "@/lib/admin/news-source";
import { readEnum, readSearch, type SearchParams } from "@/lib/services/query";
import { CONTENT_STATUSES } from "@/types/cms";
import { archiveNewsAction, publishNewsAction } from "./actions";

export const metadata: Metadata = {
  title: "Berita | UVICS Admin",
};

export default async function AdminNewsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const connected = isNewsConnected();
  const notice = noticeMessage(readEnum(params, "notice", CMS_NOTICES), "berita");
  const result = await listAdminNews();

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Berita"
        description="Kelola artikel berita dan pengumuman UVICS. Berita berstatus Terbit langsung tampil di website."
        actions={
          connected ? (
            <Button href="/admin/news/new" size="sm">
              <Plus aria-hidden="true" className="mr-1.5 size-4" />
              Tambah berita
            </Button>
          ) : undefined
        }
      />
      <CmsNotice message={notice} />
      {!connected ? (
        <NewsNotConnected />
      ) : result.ok ? (
        <CmsIndex
          noun="berita"
          basePath="/admin/news"
          rows={result.data}
          status={readEnum(params, "status", CONTENT_STATUSES)}
          search={readSearch(params)}
          publish={publishNewsAction}
          archive={archiveNewsAction}
        />
      ) : (
        <ErrorState title="Daftar berita belum bisa dimuat" message={result.error.message} />
      )}
    </div>
  );
}
