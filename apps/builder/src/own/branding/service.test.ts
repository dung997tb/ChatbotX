// @vitest-environment node
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@chatbotx.io/database/client", () => ({
  db: {},
  eq: vi.fn(),
  sql: vi.fn(),
}))
vi.mock("@chatbotx.io/database/schema", () => ({
  ownPlatformSettingsModel: {},
}))
vi.mock("@/lib/log", () => ({
  logger: { info: vi.fn(), error: vi.fn() },
}))

import {
  BrandingValidationError,
  validatePlatformBrandingInput,
} from "./service"

describe("validatePlatformBrandingInput", () => {
  it("validates and trims valid input, defaulting omitted optional fields to empty strings", () => {
    expect(
      validatePlatformBrandingInput({
        platformName: "  Acme Platform  ",
        primaryColor: " #1a2b3c ",
      }),
    ).toEqual({
      platformName: "Acme Platform",
      logoUrl: "",
      faviconUrl: "",
      primaryColor: "#1a2b3c",
      supportUrl: "",
    })
  })

  it("accepts all valid fields", () => {
    expect(
      validatePlatformBrandingInput({
        platformName: "Acme",
        logoUrl: "https://example.com/logo.png",
        faviconUrl: "https://example.com/favicon.ico",
        primaryColor: "#abc",
        supportUrl: "http://support.example.com",
      }),
    ).toEqual({
      platformName: "Acme",
      logoUrl: "https://example.com/logo.png",
      faviconUrl: "https://example.com/favicon.ico",
      primaryColor: "#abc",
      supportUrl: "http://support.example.com",
    })
  })

  it("rejects non-object bodies", () => {
    expect(() => validatePlatformBrandingInput(null)).toThrow(
      BrandingValidationError,
    )
    expect(() => validatePlatformBrandingInput([])).toThrow(
      BrandingValidationError,
    )
  })

  it("rejects empty or over-long platformName", () => {
    expect(() =>
      validatePlatformBrandingInput({ platformName: "   " }),
    ).toThrow(BrandingValidationError)
    expect(() =>
      validatePlatformBrandingInput({ platformName: "a".repeat(61) }),
    ).toThrow(BrandingValidationError)
  })

  it("rejects invalid primaryColor", () => {
    expect(() =>
      validatePlatformBrandingInput({
        platformName: "Acme",
        primaryColor: "blue",
      }),
    ).toThrow(BrandingValidationError)
  })

  it("rejects non-http(s) URLs", () => {
    expect(() =>
      validatePlatformBrandingInput({
        platformName: "Acme",
        logoUrl: "javascript:alert(1)",
      }),
    ).toThrow(BrandingValidationError)
    expect(() =>
      validatePlatformBrandingInput({
        platformName: "Acme",
        faviconUrl: "/relative.png",
      }),
    ).toThrow(BrandingValidationError)
    expect(() =>
      validatePlatformBrandingInput({
        platformName: "Acme",
        supportUrl: "ftp://example.com",
      }),
    ).toThrow(BrandingValidationError)
  })
})
