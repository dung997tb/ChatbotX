import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"
import { bigintAsString, timestampConfig } from "../../partials/shared"

/**
 * Clean-room audit log table storing workspace-scoped and platform-wide audit events.
 */
export const ownAuditEntriesModel = pgTable(
  "own_audit_entries",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: bigintAsString(),
    actorUserId: text(),
    actorEmail: text(),
    action: text().notNull(),
    targetType: text(),
    targetId: text(),
    metadata: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp(timestampConfig).defaultNow().notNull(),
  },
  (table) => [
    index("own_audit_entries_workspace_id_created_at_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
    index("own_audit_entries_created_at_idx").on(table.createdAt),
  ],
)

export type OwnAuditEntry = typeof ownAuditEntriesModel.$inferSelect
export type NewOwnAuditEntry = typeof ownAuditEntriesModel.$inferInsert
