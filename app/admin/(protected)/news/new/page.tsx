import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { BackLink } from "@/components/admin/cms/BackLink";
import { NewsForm } from "@/components/admin/cms/NewsForm";
import { NewsNotConnected } from "@/components/admin/cms/NewsNotConnected";
import { isNewsConnected } from "@/lib/admin/news-source";

export const metadata: Metadata = {
  title: "Tambah Berita | UVICS Admin",
};

export default async function NewNewsPage() {
  return (
    <div className="space-y-6">
      <BackLink href="/admin/news">Daftar berita</BackLink>
      <AdminPageHeader
        title="Tambah berita"
        description="Berita baru tersimpan sebagai Draf dan belum tampil di website sampai diterbitkan."
      />
      {isNewsConnected() ? <NewsForm /> : <NewsNotConnected />}
    </div>
  );
}
