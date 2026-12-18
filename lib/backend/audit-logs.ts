import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { PageMeta } from "@/lib/services/query";
import type { Database } from "@/types/database";
import { optional, parseQuery, rangeOf } from "./content";
import { databaseError } from "./errors";
import { calendarDateSchema, paginationMeta, paginationSchema } from "./validation";

type Client = SupabaseClient<Database>;

export interface AuditLogRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  created_at: string;
  changed_fields: string[];
  actor: { name: string } | null;
}

const auditLogFilterSchema = z
  .object({
    action: optional(z.string().regex(/^[A-Z][A-Z_]{0,79}$/)),
    entity_type: optional(z.string().regex(/^[a-z][a-z_]{0,79}$/)),
    from: optional(calendarDateSchema),
    to: optional(calendarDateSchema),
  })
  .refine(({ from, to }) => !from || !to || from <= to);

export type AuditLogFilter = z.infer<typeof auditLogFilterSchema>;

// Payload bisa berisi data privat, jadi hanya nama field yang berubah yang dibaca.
const AUDIT_FIELDS =
  "id,action,entity_type,entity_id,created_at,changed_fields:new_values->changed_fields,actor:admins(name)";

/** Membaca log terbaru lewat sesi admin dengan rentang tanggal WITA inklusif. */
export async function listAuditLogs(
  client: Client,
  raw: unknown,
): Promise<{ items: AuditLogRow[]; pagination: PageMeta }> {
  const pagination = parseQuery(paginationSchema, raw);
  const { action, entity_type, from, to } = parseQuery(auditLogFilterSchema, raw);

  let query = client.from("audit_logs").select(AUDIT_FIELDS, { count: "exact" });
  if (action) query = query.eq("action", action);
  if (entity_type) query = query.eq("entity_type", entity_type);
  if (from) query = query.gte("created_at", `${from}T00:00:00+08:00`);
  if (to) {
    const [year, month, day] = to.split("-").map(Number);
    const nextDay = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
    query = query.lt("created_at", `${nextDay}T00:00:00+08:00`);
  }

  const { data, count, error } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(...rangeOf(pagination));

  if (error) databaseError(error);

  return {
    items: (data ?? []).map(({ changed_fields, ...row }) => ({
      ...row,
      changed_fields: Array.isArray(changed_fields)
        ? changed_fields.filter((field) => typeof field === "string")
        : [],
    })),
    pagination: paginationMeta(pagination.page, pagination.page_size, count ?? 0),
  };
}
