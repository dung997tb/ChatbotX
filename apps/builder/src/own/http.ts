import "server-only"
import { type NextRequest, NextResponse } from "next/server"
import { getCurrentUserId } from "@/lib/auth/utils"
import { logger } from "@/lib/log"
import { isOwnFeaturesEnabled } from "@/own/flag"
import { OwnPermissionError, RbacValidationError } from "@/own/rbac/service"
import { TeamNotFoundError, TeamValidationError } from "@/own/teams/service"

const MAX_PG_BIGINT = 9223372036854775807n
const DIGITS_RE = /^\d+$/

export type OwnAuthResult =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse }

export async function requireOwnAuth(): Promise<OwnAuthResult> {
  if (!isOwnFeaturesEnabled()) {
    return {
      ok: false,
      response: NextResponse.json({ message: "Not found" }, { status: 404 }),
    }
  }

  const userId = await getCurrentUserId()
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    }
  }

  return { ok: true, userId }
}

export function parseBigintId(value: string): string | null {
  const trimmed = value.trim()
  if (!DIGITS_RE.test(trimmed)) {
    return null
  }
  try {
    const parsed = BigInt(trimmed)
    return parsed >= 0n && parsed <= MAX_PG_BIGINT ? trimmed : null
  } catch {
    return null
  }
}

export async function parseJsonObject(
  req: NextRequest,
): Promise<
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 },
      ),
    }
  }

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Request body must be a JSON object" },
        { status: 400 },
      ),
    }
  }

  return { ok: true, body: raw as Record<string, unknown> }
}

export function handleOwnRouteError(
  err: unknown,
  fallbackMessage: string,
): NextResponse {
  if (err instanceof OwnPermissionError) {
    return NextResponse.json({ error: err.message }, { status: 403 })
  }
  if (err instanceof TeamNotFoundError) {
    return NextResponse.json({ error: err.message }, { status: 404 })
  }
  if (
    err instanceof RbacValidationError ||
    err instanceof TeamValidationError
  ) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }

  logger.error({ err }, fallbackMessage)
  return NextResponse.json({ error: fallbackMessage }, { status: 500 })
}
