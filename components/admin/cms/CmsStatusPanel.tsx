import type { CmsNoun } from "@/lib/admin/cms";
import { formatDate, toWitaDate } from "@/lib/format/date";
import type { ContentStatus } from "@/types/cms";
import { CmsStatusAction, type StatusMutation } from "./CmsStatusAction";

interface CmsStatusPanelProps {
  entry: {
    id: string;
    title: string;
    status: ContentStatus;
    created_at: string;
    updated_at: string;
    published_at?: string | null;
  };
  noun: CmsNoun;
  basePath: string;
  publish: StatusMutation;
  archive: StatusMutation;
}

/** Bagian bawah kartu Publikasi di halaman edit: aksi status dan info entri. */
export function CmsStatusPanel({
  entry,
  noun,
  basePath,
  publish,
  archive,
}: CmsStatusPanelProps) {
  const dates: Array<[string, string]> = [
    ...(entry.published_at
      ? ([["Pertama terbit", entry.published_at]] as Array<[string, string]>)
      : []),
    ["Dibuat", entry.created_at],
    ["Diperbarui", entry.updated_at],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2 [&>button]:w-full">
        <CmsStatusAction
          id={entry.id}
          title={entry.title}
          status={entry.status}
          noun={noun}
          publish={publish}
          archive={archive}
          returnTo={`${basePath}/${entry.id}`}
        />
      </div>
      <div className="border-t border-admin-line-soft pt-4">
        <h3 className="text-sm font-semibold text-admin-ink">
          Info entri
        </h3>
        <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {dates.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-admin-ink-muted">{label}</dt>
              <dd className="text-right text-admin-ink">{formatDate(toWitaDate(value))}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
