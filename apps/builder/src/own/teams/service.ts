import "server-only"
import {
  and,
  asc,
  // biome-ignore lint/style/noRestrictedImports: clean-room own service keeps DB access self-contained inside apps/builder/src/own without adding files to packages/business.
  db,
  desc,
  eq,
  type SQL,
  sql,
} from "@chatbotx.io/database/client"
import {
  type OwnConversationTeamAssignment,
  type OwnInboxTeam,
  type OwnInboxTeamMember,
  ownConversationTeamAssignmentsModel,
  ownInboxTeamMembersModel,
  ownInboxTeamsModel,
} from "@chatbotx.io/database/schema"
import { recordAudit } from "@/own/audit/service"
import { assertOwnPermission, getMembership } from "@/own/rbac/service"

const MAX_TEAM_NAME_LENGTH = 80
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class TeamValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "TeamValidationError"
  }
}

export class TeamNotFoundError extends Error {
  constructor(message = "Team not found") {
    super(message)
    this.name = "TeamNotFoundError"
  }
}

export type CreateTeamInput = {
  name: string
  description?: string | null
}

export type AssignConversationInput = {
  teamId?: string | null
  assigneeUserId?: string | null
}

export type ListAssignmentsFilter = {
  teamId?: string
}

const isValidUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID_RE.test(value.trim())

const assertNonEmptyString = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TeamValidationError(`${field} is required`)
  }
  return value.trim()
}

async function findWorkspaceTeam(
  workspaceId: string,
  teamId: string,
): Promise<OwnInboxTeam | null> {
  if (!isValidUuid(teamId)) {
    return null
  }
  const normalizedTeamId = teamId.trim()
  const [team] = await db
    .select()
    .from(ownInboxTeamsModel)
    .where(
      and(
        eq(ownInboxTeamsModel.id, normalizedTeamId),
        eq(ownInboxTeamsModel.workspaceId, workspaceId),
      ),
    )
    .limit(1)

  return team ?? null
}

export async function createTeam(
  actorUserId: string,
  workspaceId: string,
  input: CreateTeamInput,
): Promise<OwnInboxTeam> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new TeamValidationError("Team payload must be an object")
  }

  const name = assertNonEmptyString(input.name, "name")
  if (name.length > MAX_TEAM_NAME_LENGTH) {
    throw new TeamValidationError(
      `name must be at most ${MAX_TEAM_NAME_LENGTH} characters`,
    )
  }

  let description: string | null = null
  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== "string") {
      throw new TeamValidationError("description must be a string")
    }
    const trimmed = input.description.trim()
    description = trimmed.length > 0 ? trimmed : null
  }

  await assertOwnPermission(workspaceId, actorUserId, "inbox.assign")

  const [team] = await db
    .insert(ownInboxTeamsModel)
    .values({
      workspaceId,
      name,
      description,
    })
    .returning()

  await recordAudit({
    workspaceId,
    actorUserId,
    action: "own.team.created",
    targetType: "inbox_team",
    targetId: team.id,
    metadata: { name: team.name },
  })

  return team
}

export async function listTeams(workspaceId: string): Promise<OwnInboxTeam[]> {
  return await db
    .select()
    .from(ownInboxTeamsModel)
    .where(eq(ownInboxTeamsModel.workspaceId, workspaceId))
    .orderBy(asc(ownInboxTeamsModel.createdAt))
}

export async function addTeamMember(
  actorUserId: string,
  workspaceId: string,
  teamId: string,
  userId: string,
): Promise<OwnInboxTeamMember> {
  const normalizedUserId = assertNonEmptyString(userId, "userId")

  await assertOwnPermission(workspaceId, actorUserId, "inbox.assign")

  const team = await findWorkspaceTeam(workspaceId, teamId)
  if (!team) {
    throw new TeamNotFoundError("Team not found in this workspace")
  }

  const targetMembership = await getMembership(workspaceId, normalizedUserId)
  if (!targetMembership) {
    throw new TeamValidationError(
      "Target user is not a member of this workspace",
    )
  }

  const inserted = await db
    .insert(ownInboxTeamMembersModel)
    .values({
      teamId: team.id,
      userId: normalizedUserId,
    })
    .onConflictDoNothing({
      target: [
        ownInboxTeamMembersModel.teamId,
        ownInboxTeamMembersModel.userId,
      ],
    })
    .returning()

  let member = inserted[0]
  if (!member) {
    const [existing] = await db
      .select()
      .from(ownInboxTeamMembersModel)
      .where(
        and(
          eq(ownInboxTeamMembersModel.teamId, team.id),
          eq(ownInboxTeamMembersModel.userId, normalizedUserId),
        ),
      )
      .limit(1)
    member = existing
  }

  await recordAudit({
    workspaceId,
    actorUserId,
    action: "own.team.member_added",
    targetType: "inbox_team",
    targetId: team.id,
    metadata: { userId: normalizedUserId },
  })

  return member
}

export async function removeTeamMember(
  actorUserId: string,
  workspaceId: string,
  teamId: string,
  userId: string,
): Promise<{ removed: boolean }> {
  const normalizedUserId = assertNonEmptyString(userId, "userId")

  await assertOwnPermission(workspaceId, actorUserId, "inbox.assign")

  const team = await findWorkspaceTeam(workspaceId, teamId)
  if (!team) {
    throw new TeamNotFoundError("Team not found in this workspace")
  }

  const deleted = await db
    .delete(ownInboxTeamMembersModel)
    .where(
      and(
        eq(ownInboxTeamMembersModel.teamId, team.id),
        eq(ownInboxTeamMembersModel.userId, normalizedUserId),
      ),
    )
    .returning({ id: ownInboxTeamMembersModel.id })

  await recordAudit({
    workspaceId,
    actorUserId,
    action: "own.team.member_removed",
    targetType: "inbox_team",
    targetId: team.id,
    metadata: { userId: normalizedUserId, removed: deleted.length > 0 },
  })

  return { removed: deleted.length > 0 }
}

export async function assignConversation(
  actorUserId: string,
  workspaceId: string,
  conversationId: string,
  input: AssignConversationInput,
): Promise<OwnConversationTeamAssignment> {
  const normalizedConversationId = assertNonEmptyString(
    conversationId,
    "conversationId",
  )

  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new TeamValidationError("Assignment payload must be an object")
  }

  let normalizedTeamId: string | null | undefined
  if (input.teamId !== undefined) {
    if (input.teamId === null) {
      normalizedTeamId = null
    } else if (typeof input.teamId === "string" && input.teamId.trim() !== "") {
      normalizedTeamId = input.teamId.trim()
    } else {
      throw new TeamValidationError("teamId must be a valid UUID or null")
    }
  }

  let normalizedAssigneeUserId: string | null | undefined
  if (input.assigneeUserId !== undefined) {
    if (input.assigneeUserId === null) {
      normalizedAssigneeUserId = null
    } else if (
      typeof input.assigneeUserId === "string" &&
      input.assigneeUserId.trim() !== ""
    ) {
      normalizedAssigneeUserId = input.assigneeUserId.trim()
    } else {
      throw new TeamValidationError(
        "assigneeUserId must be a non-empty string or null",
      )
    }
  }

  await assertOwnPermission(workspaceId, actorUserId, "inbox.assign")

  if (typeof normalizedTeamId === "string") {
    const team = await findWorkspaceTeam(workspaceId, normalizedTeamId)
    if (!team) {
      throw new TeamNotFoundError("Team not found in this workspace")
    }
    normalizedTeamId = team.id
  }

  if (typeof normalizedAssigneeUserId === "string") {
    const assigneeMembership = await getMembership(
      workspaceId,
      normalizedAssigneeUserId,
    )
    if (!assigneeMembership) {
      throw new TeamValidationError(
        "Assignee is not a member of this workspace",
      )
    }
  }

  const updateSet: {
    updatedAt: ReturnType<typeof sql>
    teamId?: string | null
    assigneeUserId?: string | null
  } = {
    updatedAt: sql`CURRENT_TIMESTAMP`,
  }
  if (normalizedTeamId !== undefined) {
    updateSet.teamId = normalizedTeamId
  }
  if (normalizedAssigneeUserId !== undefined) {
    updateSet.assigneeUserId = normalizedAssigneeUserId
  }

  const [assignment] = await db
    .insert(ownConversationTeamAssignmentsModel)
    .values({
      workspaceId,
      conversationId: normalizedConversationId,
      teamId: normalizedTeamId ?? null,
      assigneeUserId: normalizedAssigneeUserId ?? null,
    })
    .onConflictDoUpdate({
      target: [
        ownConversationTeamAssignmentsModel.workspaceId,
        ownConversationTeamAssignmentsModel.conversationId,
      ],
      set: updateSet,
    })
    .returning()

  await recordAudit({
    workspaceId,
    actorUserId,
    action: "own.conversation.assigned",
    targetType: "conversation",
    targetId: normalizedConversationId,
    metadata: {
      teamId: assignment.teamId,
      assigneeUserId: assignment.assigneeUserId,
    },
  })

  return assignment
}

export async function listAssignments(
  workspaceId: string,
  filter: ListAssignmentsFilter = {},
): Promise<OwnConversationTeamAssignment[]> {
  const conditions: SQL[] = [
    eq(ownConversationTeamAssignmentsModel.workspaceId, workspaceId),
  ]

  if (typeof filter.teamId === "string" && filter.teamId.trim().length > 0) {
    const teamId = filter.teamId.trim()
    if (!isValidUuid(teamId)) {
      return []
    }
    conditions.push(eq(ownConversationTeamAssignmentsModel.teamId, teamId))
  }

  return await db
    .select()
    .from(ownConversationTeamAssignmentsModel)
    .where(and(...conditions))
    .orderBy(desc(ownConversationTeamAssignmentsModel.updatedAt))
}
