import { sql } from "drizzle-orm"
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { bigintAsString, timestampConfig } from "../../partials/shared"

/**
 * Clean-room per-workspace role and permission overrides layered on top of the
 * core MIT `WorkspaceMember` table without altering core tables or enums.
 */
export const ownMemberRolesModel = pgTable(
  "own_member_roles",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: bigintAsString().notNull(),
    userId: bigintAsString().notNull(),
    role: text().notNull(),
    permissions: jsonb().$type<Partial<Record<string, boolean>>>(),
    createdAt: timestamp(timestampConfig).defaultNow().notNull(),
    updatedAt: timestamp(timestampConfig)
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("own_member_roles_workspace_id_user_id_key").on(
      table.workspaceId,
      table.userId,
    ),
    index("own_member_roles_workspace_id_idx").on(table.workspaceId),
  ],
)

export type OwnMemberRoleRow = typeof ownMemberRolesModel.$inferSelect
export type NewOwnMemberRoleRow = typeof ownMemberRolesModel.$inferInsert
