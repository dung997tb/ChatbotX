import { type NextRequest, NextResponse } from "next/server"
import {
  handleOwnRouteError,
  parseBigintId,
  parseJsonObject,
  requireOwnAuth,
} from "@/own/http"
import { assertOwnPermission } from "@/own/rbac/service"
import { createTeam, listTeams } from "@/own/teams/service"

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
    await assertOwnPermission(workspaceId, authResult.userId, "inbox.view")
    const teams = await listTeams(workspaceId)
    return NextResponse.json({ teams }, { status: 200 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to list inbox teams")
  }
}

export async function POST(req: NextRequest, context: RouteContext) {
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
    const { name, description } = bodyResult.body
    const team = await createTeam(authResult.userId, workspaceId, {
      name: name as string,
      description: description as string | null | undefined,
    })
    return NextResponse.json({ team }, { status: 201 })
  } catch (err) {
    return handleOwnRouteError(err, "Failed to create inbox team")
  }
}
