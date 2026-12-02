// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"
import { isOwnFeaturesEnabled } from "./flag"

describe("isOwnFeaturesEnabled", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("returns false when OWN_FEATURES_ENABLED is unset", () => {
    vi.stubEnv("OWN_FEATURES_ENABLED", undefined)
    expect(isOwnFeaturesEnabled()).toBe(false)
  })

  it('returns true when OWN_FEATURES_ENABLED is "true"', () => {
    vi.stubEnv("OWN_FEATURES_ENABLED", "true")
    expect(isOwnFeaturesEnabled()).toBe(true)
  })

  it('returns false when OWN_FEATURES_ENABLED is "false"', () => {
    vi.stubEnv("OWN_FEATURES_ENABLED", "false")
    expect(isOwnFeaturesEnabled()).toBe(false)
  })

  it.each([
    "",
    "1",
    "0",
    "yes",
    "TRUE",
    "true ",
  ])('returns false for non-"true" value %j', (value) => {
    vi.stubEnv("OWN_FEATURES_ENABLED", value)
    expect(isOwnFeaturesEnabled()).toBe(false)
  })
})
