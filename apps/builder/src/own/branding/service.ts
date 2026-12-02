import "server-only"
// biome-ignore lint/style/noRestrictedImports: clean-room own service keeps DB access self-contained inside apps/builder/src/own without adding files to packages/business.
import { db, eq, sql } from "@chatbotx.io/database/client"
import { ownPlatformSettingsModel } from "@chatbotx.io/database/schema"
import { logger } from "@/lib/log"
import { isValidHexColor, isValidHttpUrl, resolveBranding } from "./resolve"
import type { PlatformBranding } from "./types"

export const BRANDING_SETTINGS_KEY = "branding"
const MAX_PLATFORM_NAME_LENGTH = 60
const URL_FIELDS = ["logoUrl", "faviconUrl", "supportUrl"] as const

export class BrandingValidationError extends Error {
  readonly field?: keyof PlatformBranding

  constructor(message: string, field?: keyof PlatformBranding) {
    super(message)
    this.name = "BrandingValidationError"
    this.field = field
  }
}

const assertOptionalString = (
  value: unknown,
  field: keyof PlatformBranding,
): string => {
  if (value === undefined) {
    return ""
  }
  if (typeof value !== "string") {
    throw new BrandingValidationError(`${field} must be a string`, field)
  }
  return value.trim()
}

export function validatePlatformBrandingInput(
  input: unknown,
): PlatformBranding {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new BrandingValidationError("Request body must be a JSON object")
  }

  const record = input as Record<string, unknown>

  if (typeof record.platformName !== "string") {
    throw new BrandingValidationError(
      "platformName is required and must be a string",
      "platformName",
    )
  }
  const platformName = record.platformName.trim()
  if (
    platformName.length < 1 ||
    platformName.length > MAX_PLATFORM_NAME_LENGTH
  ) {
    throw new BrandingValidationError(
      `platformName must be between 1 and ${MAX_PLATFORM_NAME_LENGTH} characters`,
      "platformName",
    )
  }

  const primaryColor = assertOptionalString(record.primaryColor, "primaryColor")
  if (primaryColor !== "" && !isValidHexColor(primaryColor)) {
    throw new BrandingValidationError(
      "primaryColor must be empty or a valid #RGB / #RRGGBB hex color",
      "primaryColor",
    )
  }

  const urls: Record<(typeof URL_FIELDS)[number], string> = {
    logoUrl: "",
    faviconUrl: "",
    supportUrl: "",
  }
  for (const field of URL_FIELDS) {
    const value = assertOptionalString(record[field], field)
    if (value !== "" && !isValidHttpUrl(value)) {
      throw new BrandingValidationError(
        `${field} must be empty or a valid http(s) URL`,
        field,
      )
    }
    urls[field] = value
  }

  return {
    platformName,
    logoUrl: urls.logoUrl,
    faviconUrl: urls.faviconUrl,
    primaryColor,
    supportUrl: urls.supportUrl,
  }
}

export async function getPlatformBranding(): Promise<PlatformBranding> {
  const [row] = await db
    .select({ value: ownPlatformSettingsModel.value })
    .from(ownPlatformSettingsModel)
    .where(eq(ownPlatformSettingsModel.key, BRANDING_SETTINGS_KEY))
    .limit(1)

  return resolveBranding(row?.value)
}

export async function setPlatformBranding(
  input: unknown,
  updatedBy?: string,
): Promise<PlatformBranding> {
  const validated = validatePlatformBrandingInput(input)

  await db
    .insert(ownPlatformSettingsModel)
    .values({
      key: BRANDING_SETTINGS_KEY,
      value: validated,
    })
    .onConflictDoUpdate({
      target: ownPlatformSettingsModel.key,
      set: {
        value: validated,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      },
    })

  logger.info(
    { updatedBy: updatedBy ?? null },
    "Updated own platform branding settings",
  )

  return validated
}
