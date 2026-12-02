import "server-only"
// biome-ignore lint/style/noRestrictedImports: clean-room own service keeps DB access self-contained inside apps/builder/src/own without adding files to packages/business.
import { and, asc, db, eq, sql } from "@chatbotx.io/database/client"
import {
  type OwnMemberRoleRow,
  ownMemberRolesModel,
  userModel,
  workspaceMemberModel,
} from "@chatbotx.io/database/schema"
import { recordAudit } from "@/own/audit/service"
import {
  isOwnAction,
  isOwnRole,
  type OwnAction,
  type OwnPermissionOverrides,
  type OwnPermissions,
  type OwnRole,
  resolvePermissions,
} from "./permissions"

export class OwnPermissionError extends Error {
  readonly code: "NOT_MEMBER" | "FORBIDDEN"
  readonly action?: OwnAction

  constructor(
    message: string,
    code: "NOT_MEMBER" | "FORBIDDEN" = "FORBIDDEN",
    action?: OwnAction,
  ) {
    super(message)
    this.name = "OwnPermissionError"
    this.code = code
    this.action = action
  }
}

export class RbacValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "RbacValidationError"
  }
}

export type WorkspaceMemberRecord = typeof workspaceMemberModel.$inferSelect

export type WorkspaceMemberWithRole = {
  id: string
  workspaceId: string
  userId: string
  email: string
  name: string | null
  coreRole: WorkspaceMemberRecord["role"]
  role: OwnRole
  permissionOverrides: OwnPermissionOverrides | null
  permissions: OwnPermissions
  createdAt: Date
}

const mapCoreRole = (coreRole: WorkspaceMemberRecord["role"]): OwnRole =>
  coreRole === "owner" ? "owner" : "agent"

const normalizePermissionOverrides = (
  overrides: unknown,
): OwnPermissionOverrides | null => {
  if (overrides === undefined || overrides === null) {
    return null
  }

  if (typeof overrides !== "object" || Array.isArray(overrides)) {
    throw new RbacValidationError(
      "permissions must be a JSON object mapping action names to booleans",
    )
  }

  const normalized: OwnPermissionOverrides = {}
  for (const [key, value] of Object.entries(
    overrides as Record<string, unknown>,
  )) {
    if (!isOwnAction(key)) {
      throw new RbacValidationError(`Unknown permission action: ${key}`)
    }
    if (typeof value !== "boolean") {
      throw new RbacValidationError(
        `Permission override for ${key} must be a boolean`,
      )
    }
    normalized[key] = value
  }

  return normalized
}

const assertNonEmptyId = (value: unknown, label: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new RbacValidationError(`${label} is required`)
  }
  return value.trim()
}

export async function getMembership(
  workspaceId: string,
  userId: string,
): Promise<WorkspaceMemberRecord | null> {
  const [row] = await db
    .select()
    .from(workspaceMemberModel)
    .where(
      and(
        eq(workspaceMemberModel.workspaceId, workspaceId),
        eq(workspaceMemberModel.userId, userId),
      ),
    )
    .limit(1)

  return row ?? null
}

async function getOwnRoleRow(
  workspaceId: string,
  userId: string,
): Promise<OwnMemberRoleRow | null> {
  const [row] = await db
    .select()
    .from(ownMemberRolesModel)
    .where(
      and(
        eq(ownMemberRolesModel.workspaceId, workspaceId),
        eq(ownMemberRolesModel.userId, userId),
      ),
    )
    .limit(1)

  return row ?? null
}

export async function getEffectiveRole(
  workspaceId: string,
  userId: string,
): Promise<OwnRole | null> {
  const membership = await getMembership(workspaceId, userId)
  if (!membership) {
    return null
  }

  const ownRow = await getOwnRoleRow(workspaceId, userId)
  if (ownRow && isOwnRole(ownRow.role)) {
    return ownRow.role
  }

  return mapCoreRole(membership.role)
}

export async function getEffectivePermissions(
  workspaceId: string,
  userId: string,
): Promise<OwnPermissions | null> {
  const membership = await getMembership(workspaceId, userId)
  if (!membership) {
    return null
  }

  const ownRow = await getOwnRoleRow(workspaceId, userId)
  const role =
    ownRow && isOwnRole(ownRow.role)
      ? ownRow.role
      : mapCoreRole(membership.role)

  return resolvePermissions(role, ownRow?.permissions ?? null)
}

export async function assertOwnPermission(
  workspaceId: string,
  userId: string,
  action: OwnAction,
): Promise<OwnPermissions> {
  const permissions = await getEffectivePermissions(workspaceId, userId)
  if (!permissions) {
    throw new OwnPermissionError(
      "User is not a member of this workspace",
      "NOT_MEMBER",
      action,
    )
  }

  if (permissions[action] !== true) {
    throw new OwnPermissionError(
      `Missing permission: ${action}`,
      "FORBIDDEN",
      action,
    )
  }

  return permissions
}

export async function setMemberRole(
  actorUserId: string,
  workspaceId: string,
  targetUserId: string,
  role: string,
  permissions?: unknown,
): Promise<OwnMemberRoleRow> {
  const normalizedTargetUserId = assertNonEmptyId(targetUserId, "userId")
  if (!isOwnRole(role)) {
    throw new RbacValidationError(`Invalid role: ${String(role)}`)
  }
  const normalizedOverrides = normalizePermissionOverrides(permissions)

  await assertOwnPermission(workspaceId, actorUserId, "members.invite")

  const targetMembership = await getMembership(
    workspaceId,
    normalizedTargetUserId,
  )
  if (!targetMembership) {
    throw new RbacValidationError(
      "Target user is not a member of this workspace",
    )
  }

  const [row] = await db
    .insert(ownMemberRolesModel)
    .values({
      workspaceId,
      userId: normalizedTargetUserId,
      role,
      permissions: normalizedOverrides,
    })
    .onConflictDoUpdate({
      target: [ownMemberRolesModel.workspaceId, ownMemberRolesModel.userId],
      set: {
        role,
        permissions: normalizedOverrides,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      },
    })
    .returning()

  await recordAudit({
    workspaceId,
    actorUserId,
    action: "own.rbac.role_updated",
    targetType: "member",
    targetId: normalizedTargetUserId,
    metadata: {
      role,
      permissions: normalizedOverrides,
    },
  })

  return row
}

export async function listMembersWithRoles(
  workspaceId: string,
): Promise<WorkspaceMemberWithRole[]> {
  const rows = await db
    .select({
      id: workspaceMemberModel.id,
      workspaceId: workspaceMemberModel.workspaceId,
      userId: workspaceMemberModel.userId,
      coreRole: workspaceMemberModel.role,
      createdAt: workspaceMemberModel.createdAt,
      email: userModel.email,
      name: userModel.name,
      ownRole: ownMemberRolesModel.role,
      ownPermissions: ownMemberRolesModel.permissions,
    })
    .from(workspaceMemberModel)
    .innerJoin(userModel, eq(userModel.id, workspaceMemberModel.userId))
    .leftJoin(
      ownMemberRolesModel,
      and(
        eq(ownMemberRolesModel.workspaceId, workspaceMemberModel.workspaceId),
        eq(ownMemberRolesModel.userId, workspaceMemberModel.userId),
      ),
    )
    .where(eq(workspaceMemberModel.workspaceId, workspaceId))
    .orderBy(asc(workspaceMemberModel.createdAt))

  return rows.map((row) => {
    const role: OwnRole =
      row.ownRole && isOwnRole(row.ownRole)
        ? row.ownRole
        : mapCoreRole(row.coreRole)
    const permissionOverrides =
      (row.ownPermissions as OwnPermissionOverrides | null) ?? null
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      userId: row.userId,
      email: row.email,
      name: row.name,
      coreRole: row.coreRole,
      role,
      permissionOverrides,
      permissions: resolvePermissions(role, permissionOverrides),
      createdAt: row.createdAt,
    }
  })
}
