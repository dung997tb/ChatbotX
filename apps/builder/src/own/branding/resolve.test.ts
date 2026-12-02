// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  isValidHexColor,
  isValidHttpUrl,
  pickBrandingMetadata,
  resolveBranding,
} from "./resolve"
import { DEFAULT_BRANDING } from "./types"

describe("isValidHexColor", () => {
  it.each([
    "#000",
    "#FFF",
    "#abc",
    "#123456",
    "#aBcDeF",
  ])("accepts valid hex color %s", (color) => {
    expect(isValidHexColor(color)).toBe(true)
  })

  it.each([
    "",
    "#",
    "123456",
    "#12",
    "#1234",
    "#12345",
    "#1234567",
    "#12345678",
    "#gggggg",
    "red",
    "rgb(0,0,0)",
  ])("rejects invalid hex color %j", (color) => {
    expect(isValidHexColor(color)).toBe(false)
  })
})

describe("isValidHttpUrl", () => {
  it.each([
    "https://example.com/logo.png",
    "http://localhost:3123/icon.ico",
  ])("accepts http(s) URL %s", (url) => {
    expect(isValidHttpUrl(url)).toBe(true)
  })

  it.each([
    "",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "ftp://example.com/logo.png",
    "/relative/path.png",
    "not-a-url",
  ])("rejects non-http(s) URL %j", (url) => {
    expect(isValidHttpUrl(url)).toBe(false)
  })
})

describe("resolveBranding", () => {
  it.each([
    null,
    undefined,
    "branding",
    42,
    true,
    [],
    ["ChatbotX"],
  ])("returns defaults for non-object stored value %j", (stored) => {
    expect(resolveBranding(stored)).toEqual(DEFAULT_BRANDING)
    expect(resolveBranding(stored)).not.toBe(DEFAULT_BRANDING)
  })

  it("merges partial valid overrides over defaults", () => {
    expect(
      resolveBranding({
        platformName: "  Acme Chat  ",
        primaryColor: "#1a2b3c",
      }),
    ).toEqual({
      platformName: "Acme Chat",
      logoUrl: "",
      faviconUrl: "",
      primaryColor: "#1a2b3c",
      supportUrl: "",
    })
  })

  it("ignores wrong field types and blank platformName", () => {
    expect(
      resolveBranding({
        platformName: "   ",
        logoUrl: 123,
        faviconUrl: null,
        primaryColor: { hex: "#fff" },
        supportUrl: ["https://example.com"],
      }),
    ).toEqual(DEFAULT_BRANDING)
  })

  // Documented choice: invalid stored colors are ignored and fall back to ""
  // rather than letting arbitrary/unsafe CSS strings pass through.
  it("ignores invalid primaryColor and falls back to empty string", () => {
    expect(
      resolveBranding({
        platformName: "Acme",
        primaryColor: "not-a-color",
      }),
    ).toEqual({
      ...DEFAULT_BRANDING,
      platformName: "Acme",
      primaryColor: "",
    })
  })

  it("ignores non-http(s) URLs and keeps valid http(s) URLs", () => {
    expect(
      resolveBranding({
        platformName: "Acme",
        logoUrl: "https://cdn.example.com/logo.png",
        faviconUrl: "javascript:alert(1)",
        supportUrl: "http://support.example.com/help",
      }),
    ).toEqual({
      ...DEFAULT_BRANDING,
      platformName: "Acme",
      logoUrl: "https://cdn.example.com/logo.png",
      faviconUrl: "",
      supportUrl: "http://support.example.com/help",
    })
  })

  it("drops unknown keys", () => {
    const resolved = resolveBranding({
      platformName: "Acme",
      unknownField: "should-be-dropped",
      extra: 123,
    })

    expect(resolved).toEqual({
      ...DEFAULT_BRANDING,
      platformName: "Acme",
    })
    expect(Object.keys(resolved).sort()).toEqual([
      "faviconUrl",
      "logoUrl",
      "platformName",
      "primaryColor",
      "supportUrl",
    ])
  })
})

describe("pickBrandingMetadata", () => {
  it("uses custom platformName over fallbackName", () => {
    expect(
      pickBrandingMetadata(
        {
          ...DEFAULT_BRANDING,
          platformName: "  OwnBrand Test  ",
          faviconUrl: "https://cdn.example.com/favicon.png",
        },
        "Tenant Fallback",
      ),
    ).toEqual({
      title: "OwnBrand Test",
      faviconUrl: "https://cdn.example.com/favicon.png",
    })
  })

  it("falls back to fallbackName when platformName is empty or whitespace", () => {
    expect(
      pickBrandingMetadata(
        {
          ...DEFAULT_BRANDING,
          platformName: "   ",
          faviconUrl: "",
        },
        "Tenant Fallback",
      ),
    ).toEqual({
      title: "Tenant Fallback",
      faviconUrl: null,
    })
  })

  it("passes through non-empty faviconUrl and returns null when empty", () => {
    expect(
      pickBrandingMetadata(
        {
          ...DEFAULT_BRANDING,
          faviconUrl: "https://example.com/icon.ico",
        },
        "Fallback",
      ).faviconUrl,
    ).toBe("https://example.com/icon.ico")

    expect(
      pickBrandingMetadata(
        {
          ...DEFAULT_BRANDING,
          faviconUrl: "   ",
        },
        "Fallback",
      ).faviconUrl,
    ).toBeNull()
  })
})
