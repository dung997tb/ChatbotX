import { NextResponse } from "next/server"
import { isOwnFeaturesEnabled } from "@/own/flag"

export const dynamic = "force-dynamic"

export function GET() {
  return NextResponse.json(
    {
      ok: true,
      ownFeaturesEnabled: isOwnFeaturesEnabled(),
    },
    { status: 200 },
  )
}
