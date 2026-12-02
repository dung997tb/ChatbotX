import { type NextRequest, NextResponse } from "next/server"
import {
  handleOwnRouteError,
  parseBigintId,
  parseJsonObject,
  requireOwnAuth,
} from "@/own/http"
import {
  getMembership,
  listMembersWithRoles,
  setMemberRole,
} from "@/own/rbac/service"

export const dynamic = "force-dynamic"

type RouteContext = {
  params: Promise<{ workspaceId: string }>
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const authResult = await requireOwnAuth()
  if (!authResult.ok) {
    return authResult.response
  }

  const { workspaceId: rawWorkspaceId } = await context.params
  const workspaceId = parseBigintId(rawWorkspaceId)
  if (!workspaceId) {
    return NextResponse.json({ error: "Invalid workspaceId" }, { status: 400 })
  }

  try {
    const membership = await getMembership(workspaceId, authResult.userId)
    if (!membership) {
      return NextResponse.json(
        { error: "User is not a member of this workspace" },
        { status: 403 },
      )
    }

    const members = await listMembersWithRoles(workspaceId)
    return NextResponse.json({ members }, { status: 200 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to list workspace members")
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  const authResult = await requireOwnAuth()
  if (!authResult.ok) {
    return authResult.response
  }

  const { workspaceId: rawWorkspaceId } = await context.params
  const workspaceId = parseBigintId(rawWorkspaceId)
  if (!workspaceId) {
    return NextResponse.json({ error: "Invalid workspaceId" }, { status: 400 })
  }

  const bodyResult = await parseJsonObject(req)
  if (!bodyResult.ok) {
    return bodyResult.response
  }

  try {
    const { userId, role, permissions } = bodyResult.body
    const memberRole = await setMemberRole(
      authResult.userId,
      workspaceId,
      userId as string,
      role as string,
      permissions,
    )
    return NextResponse.json({ memberRole }, { status: 200 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to update member role")
  }
}
