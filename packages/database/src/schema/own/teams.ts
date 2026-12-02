import { sql } from "drizzle-orm"
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { bigintAsString, timestampConfig } from "../../partials/shared"

/**
 * Clean-room inbox teams scoped to a workspace.
 */
export const ownInboxTeamsModel = pgTable(
  "own_inbox_teams",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: bigintAsString().notNull(),
    name: text().notNull(),
    description: text(),
    createdAt: timestamp(timestampConfig).defaultNow().notNull(),
    updatedAt: timestamp(timestampConfig)
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("own_inbox_teams_workspace_id_idx").on(table.workspaceId)],
)

export type OwnInboxTeam = typeof ownInboxTeamsModel.$inferSelect
export type NewOwnInboxTeam = typeof ownInboxTeamsModel.$inferInsert

/**
 * Clean-room membership join table for inbox teams.
 */
export const ownInboxTeamMembersModel = pgTable(
  "own_inbox_team_members",
  {
    id: uuid().primaryKey().defaultRandom(),
    teamId: uuid()
      .notNull()
      .references(() => ownInboxTeamsModel.id, { onDelete: "cascade" }),
    userId: bigintAsString().notNull(),
    createdAt: timestamp(timestampConfig).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("own_inbox_team_members_team_id_user_id_key").on(
      table.teamId,
      table.userId,
    ),
  ],
)

export type OwnInboxTeamMember = typeof ownInboxTeamMembersModel.$inferSelect
export type NewOwnInboxTeamMember = typeof ownInboxTeamMembersModel.$inferInsert

/**
 * Clean-room conversation assignment to an inbox team and/or assignee user,
 * strictly scoped by workspaceId.
 */
export const ownConversationTeamAssignmentsModel = pgTable(
  "own_conversation_team_assignments",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: bigintAsString().notNull(),
    conversationId: text().notNull(),
    teamId: uuid().references(() => ownInboxTeamsModel.id, {
      onDelete: "set null",
    }),
    assigneeUserId: bigintAsString(),
    createdAt: timestamp(timestampConfig).defaultNow().notNull(),
    updatedAt: timestamp(timestampConfig)
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex(
      "own_conversation_team_assignments_workspace_id_conversation_id_key",
    ).on(table.workspaceId, table.conversationId),
    index("own_conversation_team_assignments_workspace_id_team_id_idx").on(
      table.workspaceId,
      table.teamId,
    ),
    index("own_conversation_team_assignments_team_id_idx").on(table.teamId),
  ],
)

export type OwnConversationTeamAssignment =
  typeof ownConversationTeamAssignmentsModel.$inferSelect
export type NewOwnConversationTeamAssignment =
  typeof ownConversationTeamAssignmentsModel.$inferInsert
