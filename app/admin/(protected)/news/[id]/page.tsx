import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { BackLink } from "@/components/admin/cms/BackLink";
import { CmsEntryMeta } from "@/components/admin/cms/CmsEntryMeta";
import { CmsNotice } from "@/components/admin/cms/CmsNotice";
import { CmsStatusPanel } from "@/components/admin/cms/CmsStatusPanel";
import { NewsForm } from "@/components/admin/cms/NewsForm";
import { NewsNotConnected } from "@/components/admin/cms/NewsNotConnected";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { CMS_NOTICES, cmsPublicHref, noticeMessage } from "@/lib/admin/cms";
import { getAdminNews, isNewsConnected } from "@/lib/admin/news-source";
import { readEnum, type SearchParams } from "@/lib/services/query";
import { archiveNewsAction, publishNewsAction } from "../actions";

export const metadata: Metadata = {
  title: "Edit Berita | UVICS Admin",
};

interface EditNewsPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}

export default async function EditNewsPage({ params, searchParams }: EditNewsPageProps) {
  const { id } = await params;
  const notice = noticeMessage(readEnum(await searchParams, "notice", CMS_NOTICES), "berita");
  if (!isNewsConnected())
    return (
      <div className="space-y-6">
        <BackLink href="/admin/news">Daftar berita</BackLink>
        <AdminPageHeader title="Edit berita" />
        <NewsNotConnected />
      </div>
    );
  const result = await getAdminNews(id);
  if (!result.ok && result.error.code === "NOT_FOUND") notFound();
  const publicHref = result.ok
    ? cmsPublicHref("berita", result.data.slug, result.data.status)
    : undefined;

  return (
    <div className="space-y-6">
      <BackLink href="/admin/news">Daftar berita</BackLink>
      <AdminPageHeader
        title={result.ok ? result.data.title : "Edit berita"}
        description={
          result.ok ? (
            <CmsEntryMeta
              status={result.data.status}
              slug={result.data.slug}
              updatedAt={result.data.updated_at}
            />
          ) : undefined
        }
        actions={
          publicHref ? (
            <Button
              href={publicHref}
              external
              variant="ghost"
              size="sm"
              className="gap-1.5 border border-admin-line-strong"
            >
              Lihat di website
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </Button>
          ) : undefined
        }
      />
      <CmsNotice message={notice} />
      {result.ok ? (
        <NewsForm
          // Muat ulang nilai form setelah simpan (updated_at berubah).
          key={result.data.updated_at}
          post={result.data}
          statusSlot={
            <CmsStatusPanel
              entry={result.data}
              noun="berita"
              basePath="/admin/news"
              publish={publishNewsAction}
              archive={archiveNewsAction}
            />
          }
        />
      ) : (
        <ErrorState title="Berita belum bisa dimuat" message={result.error.message} />
      )}
    </div>
  );
}
