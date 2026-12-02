import { type NextRequest, NextResponse } from "next/server"
import {
  handleOwnRouteError,
  parseBigintId,
  parseJsonObject,
  requireOwnAuth,
} from "@/own/http"
import { addTeamMember, removeTeamMember } from "@/own/teams/service"

export const dynamic = "force-dynamic"

type RouteContext = {
  params: Promise<{ workspaceId: string; teamId: string }>
}

export async function POST(req: NextRequest, context: RouteContext) {
  const authResult = await requireOwnAuth()
  if (!authResult.ok) {
    return authResult.response
  }

  const { workspaceId: rawWorkspaceId, teamId } = await context.params
  const workspaceId = parseBigintId(rawWorkspaceId)
  if (!workspaceId) {
    return NextResponse.json({ error: "Invalid workspaceId" }, { status: 400 })
  }

  const bodyResult = await parseJsonObject(req)
  if (!bodyResult.ok) {
    return bodyResult.response
  }

  try {
    const member = await addTeamMember(
      authResult.userId,
      workspaceId,
      teamId,
      bodyResult.body.userId as string,
    )
    return NextResponse.json({ member }, { status: 200 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to add team member")
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const authResult = await requireOwnAuth()
  if (!authResult.ok) {
    return authResult.response
  }

  const { workspaceId: rawWorkspaceId, teamId } = await context.params
  const workspaceId = parseBigintId(rawWorkspaceId)
  if (!workspaceId) {
    return NextResponse.json({ error: "Invalid workspaceId" }, { status: 400 })
  }

  const bodyResult = await parseJsonObject(req)
  if (!bodyResult.ok) {
    return bodyResult.response
  }

  try {
    const result = await removeTeamMember(
      authResult.userId,
      workspaceId,
      teamId,
      bodyResult.body.userId as string,
    )
    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to remove team member")
  }
}
