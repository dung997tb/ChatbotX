import { type NextRequest, NextResponse } from "next/server"
import {
  handleOwnRouteError,
  parseBigintId,
  parseJsonObject,
  requireOwnAuth,
} from "@/own/http"
import { assertOwnPermission } from "@/own/rbac/service"
import { assignConversation, listAssignments } from "@/own/teams/service"

export const dynamic = "force-dynamic"

type RouteContext = {
  params: Promise<{ workspaceId: string }>
}

export async function GET(req: NextRequest, context: RouteContext) {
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
    await assertOwnPermission(workspaceId, authResult.userId, "inbox.view")
    const teamId = req.nextUrl.searchParams.get("teamId")?.trim() || undefined
    const assignments = await listAssignments(workspaceId, { teamId })
    return NextResponse.json({ assignments }, { status: 200 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to list conversation assignments")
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
    const { conversationId, teamId, assigneeUserId } = bodyResult.body
    const assignment = await assignConversation(
      authResult.userId,
      workspaceId,
      conversationId as string,
      {
        teamId: teamId as string | null | undefined,
        assigneeUserId: assigneeUserId as string | null | undefined,
      },
    )
    return NextResponse.json({ assignment }, { status: 200 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to assign conversation")
  }
}
