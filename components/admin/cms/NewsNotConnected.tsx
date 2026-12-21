import { DatabaseZap } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

// shortcut: keadaan sementara sampai #77 menyediakan backend berita; hapus bersama `isNewsConnected`.
/** Keadaan jujur modul berita tanpa backend: tidak ada data contoh di luar mode mock. */
export function NewsNotConnected() {
  return (
    <EmptyState
      icon={DatabaseZap}
      title="Modul berita belum terhubung ke database"
      message="Tabel dan aksi berita sedang disiapkan. Daftar, tambah, dan edit berita bisa dipakai setelah backend berita selesai."
      className="bg-admin-panel"
    />
  );
}
