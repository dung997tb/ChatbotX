import { type NextRequest, NextResponse } from "next/server"
import { getCurrentUserId } from "@/lib/auth/utils"
import { logger } from "@/lib/log"
import { listAuditEntries } from "@/own/audit/service"
import { isOwnFeaturesEnabled } from "@/own/flag"

export const dynamic = "force-dynamic"

const parseOptionalInt = (raw: string | null): number | undefined => {
  if (raw === null || raw.trim() === "") {
    return
  }
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined
}

export async function GET(req: NextRequest) {
  if (!isOwnFeaturesEnabled()) {
    return NextResponse.json({ message: "Not found" }, { status: 404 })
  }

  const userId = await getCurrentUserId()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Fine-grained per-workspace authorization is deferred to the RBAC slice.
  const { searchParams } = req.nextUrl
  const workspaceId = searchParams.get("workspaceId")?.trim() || undefined
  const action = searchParams.get("action")?.trim() || undefined
  const limit = parseOptionalInt(searchParams.get("limit"))
  const offset = parseOptionalInt(searchParams.get("offset"))

  try {
    const entries = await listAuditEntries({
      workspaceId,
      action,
      limit,
      offset,
    })
    return NextResponse.json({ entries }, { status: 200 })
  } catch (error) {
    logger.error({ err: error }, "Failed to list own audit entries")
    return NextResponse.json(
      { message: "Failed to load audit entries" },
      { status: 500 },
    )
  }
}
