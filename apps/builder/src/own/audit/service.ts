import "server-only"
// biome-ignore lint/style/noRestrictedImports: clean-room own service keeps DB access self-contained inside apps/builder/src/own without adding files to packages/business.
import { and, db, desc, eq, type SQL } from "@chatbotx.io/database/client"
import {
  type OwnAuditEntry,
  ownAuditEntriesModel,
} from "@chatbotx.io/database/schema"
import { logger } from "@/lib/log"

export const DEFAULT_AUDIT_LIMIT = 50
export const MAX_AUDIT_LIMIT = 200

export type RecordAuditInput = {
  workspaceId?: string | null
  actorUserId?: string | null
  actorEmail?: string | null
  action: string
  targetType?: string | null
  targetId?: string | null
  metadata?: Record<string, unknown> | null
}

export type ListAuditEntriesFilter = {
  workspaceId?: string | null
  actorUserId?: string | null
  action?: string | null
  limit?: number
  offset?: number
}

const normalizeLimit = (limit: number | undefined): number => {
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit <= 0) {
    return DEFAULT_AUDIT_LIMIT
  }
  return Math.min(MAX_AUDIT_LIMIT, Math.floor(limit))
}

const normalizeOffset = (offset: number | undefined): number => {
  if (typeof offset !== "number" || !Number.isFinite(offset) || offset < 0) {
    return 0
  }
  return Math.floor(offset)
}

export async function recordAudit(entry: RecordAuditInput): Promise<boolean> {
  try {
    await db.insert(ownAuditEntriesModel).values({
      workspaceId: entry.workspaceId ?? null,
      actorUserId: entry.actorUserId ?? null,
      actorEmail: entry.actorEmail ?? null,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      metadata: entry.metadata ?? null,
    })
    return true
  } catch (err) {
    logger.error({ err, action: entry.action }, "Failed to record audit entry")
    return false
  }
}

export async function listAuditEntries(
  filter: ListAuditEntriesFilter = {},
): Promise<OwnAuditEntry[]> {
  const conditions: SQL[] = []

  if (typeof filter.workspaceId === "string" && filter.workspaceId.length > 0) {
    conditions.push(eq(ownAuditEntriesModel.workspaceId, filter.workspaceId))
  }
  if (typeof filter.actorUserId === "string" && filter.actorUserId.length > 0) {
    conditions.push(eq(ownAuditEntriesModel.actorUserId, filter.actorUserId))
  }
  if (typeof filter.action === "string" && filter.action.length > 0) {
    conditions.push(eq(ownAuditEntriesModel.action, filter.action))
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined
  const limit = normalizeLimit(filter.limit)
  const offset = normalizeOffset(filter.offset)

  return await db
    .select()
    .from(ownAuditEntriesModel)
    .where(whereClause)
    .orderBy(desc(ownAuditEntriesModel.createdAt))
    .limit(limit)
    .offset(offset)
}
