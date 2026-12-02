import { type NextRequest, NextResponse } from "next/server"
import { getCurrentUserId } from "@/lib/auth/utils"
import { logger } from "@/lib/log"
import { recordAudit } from "@/own/audit/service"
import {
  BrandingValidationError,
  getPlatformBranding,
  setPlatformBranding,
} from "@/own/branding/service"
import { isOwnFeaturesEnabled } from "@/own/flag"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const branding = await getPlatformBranding()
    return NextResponse.json({ branding }, { status: 200 })
  } catch (error) {
    logger.error({ err: error }, "Failed to read own platform branding")
    return NextResponse.json(
      { message: "Failed to load platform branding" },
      { status: 500 },
    )
  }
}

export async function PUT(req: NextRequest) {
  if (!isOwnFeaturesEnabled()) {
    return NextResponse.json({ message: "Not found" }, { status: 404 })
  }

  const userId = await getCurrentUserId()
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ message: "Invalid JSON body" }, { status: 400 })
  }

  try {
    const branding = await setPlatformBranding(body, userId)
    await recordAudit({
      actorUserId: userId,
      action: "own.branding.updated",
      targetType: "platform_settings",
      targetId: "branding",
    })
    return NextResponse.json({ branding }, { status: 200 })
  } catch (error) {
    if (error instanceof BrandingValidationError) {
      return NextResponse.json(
        {
          message: error.message,
          ...(error.field ? { field: error.field } : {}),
        },
        { status: 400 },
      )
    }

    logger.error({ err: error }, "Failed to update own platform branding")
    return NextResponse.json(
      { message: "Failed to update platform branding" },
      { status: 500 },
    )
  }
}
