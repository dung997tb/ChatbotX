import { DEFAULT_BRANDING, type PlatformBranding } from "./types"

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

/**
 * Returns true if `value` is a CSS 3-digit or 6-digit hex color (`#RGB` or `#RRGGBB`).
 */
export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value)
}

/**
 * Returns true if `value` parses as an `http:` or `https:` URL.
 */
export function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

const resolveUrlField = (raw: unknown): string => {
  if (typeof raw !== "string") {
    return ""
  }
  const trimmed = raw.trim()
  if (trimmed === "") {
    return ""
  }
  return isValidHttpUrl(trimmed) ? trimmed : ""
}

/**
 * Safely merges a stored jsonb value over `DEFAULT_BRANDING`.
 *
 * Validation choices for corrupted/legacy stored values:
 * - Non-object values (null, primitives, arrays) return `DEFAULT_BRANDING`.
 * - Unknown keys are dropped; non-string field values fall back to defaults.
 * - Blank/whitespace `platformName` falls back to `DEFAULT_BRANDING.platformName`.
 * - Invalid `primaryColor` (anything other than `""` or `#RGB`/`#RRGGBB`) is ignored
 *   and falls back to `""` so unsafe CSS values cannot leak out of storage.
 * - Non-`http(s)` URLs in `logoUrl`, `faviconUrl`, or `supportUrl` are ignored (`""`).
 */
export function resolveBranding(stored: unknown): PlatformBranding {
  if (typeof stored !== "object" || stored === null || Array.isArray(stored)) {
    return { ...DEFAULT_BRANDING }
  }

  const record = stored as Record<string, unknown>

  const rawName =
    typeof record.platformName === "string" ? record.platformName.trim() : ""
  const platformName =
    rawName.length > 0 ? rawName : DEFAULT_BRANDING.platformName

  let primaryColor = DEFAULT_BRANDING.primaryColor
  if (typeof record.primaryColor === "string") {
    const trimmedColor = record.primaryColor.trim()
    if (trimmedColor === "" || isValidHexColor(trimmedColor)) {
      primaryColor = trimmedColor
    }
  }

  return {
    platformName,
    logoUrl: resolveUrlField(record.logoUrl),
    faviconUrl: resolveUrlField(record.faviconUrl),
    primaryColor,
    supportUrl: resolveUrlField(record.supportUrl),
  }
}

/**
 * Picks document metadata overrides (`title` and `faviconUrl`) from resolved
 * platform branding, falling back to `fallbackName` when `platformName` is blank
 * and `null` when `faviconUrl` is empty.
 */
export function pickBrandingMetadata(
  branding: Pick<PlatformBranding, "platformName" | "faviconUrl">,
  fallbackName: string,
): { title: string; faviconUrl: string | null } {
  const trimmedName = branding.platformName.trim()
  const trimmedFavicon = branding.faviconUrl.trim()

  return {
    title: trimmedName.length > 0 ? trimmedName : fallbackName,
    faviconUrl: trimmedFavicon.length > 0 ? trimmedFavicon : null,
  }
}
