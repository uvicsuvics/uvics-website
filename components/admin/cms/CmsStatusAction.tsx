import { statusAction, type CmsNoun } from "@/lib/admin/cms";
import type { OperationResult } from "@/lib/backend/errors";
import type { ContentStatus } from "@/types/cms";
import { StatusActionButton } from "./StatusActionButton";

export type StatusMutation = (id: string) => Promise<OperationResult<null>>;

interface CmsStatusActionProps {
  id: string;
  title: string;
  status: ContentStatus;
  noun: CmsNoun;
  publish: StatusMutation;
  archive: StatusMutation;
  /** URL yang dibuka lagi setelah sukses; parameter `notice` ditambahkan di sini. */
  returnTo: string;
}

/** Pilih Server Action sesuai status, ikat ke id, dan tentukan URL sukses dengan `notice`. */
export function bindStatusAction({
  id,
  title,
  status,
  noun,
  publish,
  archive,
  returnTo,
}: CmsStatusActionProps) {
  const kind = statusAction(status, noun, title).kind;
  const notice = kind === "publish" ? "published" : "archived";
  return {
    action: (kind === "publish" ? publish : archive).bind(null, id),
    successHref: `${returnTo}${returnTo.includes("?") ? "&" : "?"}notice=${notice}`,
  };
}

/** Tombol aksi status untuk entri, dengan Server Action yang sudah diikat di server. */
export function CmsStatusAction(props: CmsStatusActionProps) {
  return (
    <StatusActionButton
      status={props.status}
      noun={props.noun}
      title={props.title}
      {...bindStatusAction(props)}
    />
  );
}
