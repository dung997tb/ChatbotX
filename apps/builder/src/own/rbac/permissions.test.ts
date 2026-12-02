// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  canPerform,
  OWN_ACTIONS,
  OWN_ROLES,
  type OwnAction,
  type OwnRole,
  ROLE_PERMISSIONS,
  resolvePermissions,
} from "./permissions"

const EXPECTED_MATRIX: Record<OwnRole, Record<OwnAction, boolean>> = {
  owner: {
    "inbox.view": true,
    "inbox.reply": true,
    "inbox.assign": true,
    "flows.edit": true,
    "flows.publish": true,
    "members.invite": true,
    "settings.change": true,
    "audit.view": true,
    "billing.view": true,
  },
  admin: {
    "inbox.view": true,
    "inbox.reply": true,
    "inbox.assign": true,
    "flows.edit": true,
    "flows.publish": true,
    "members.invite": true,
    "settings.change": true,
    "audit.view": true,
    "billing.view": true,
  },
  manager: {
    "inbox.view": true,
    "inbox.reply": true,
    "inbox.assign": true,
    "flows.edit": true,
    "flows.publish": true,
    "members.invite": true,
    "settings.change": false,
    "audit.view": true,
    "billing.view": false,
  },
  agent: {
    "inbox.view": true,
    "inbox.reply": true,
    "inbox.assign": true,
    "flows.edit": false,
    "flows.publish": false,
    "members.invite": false,
    "settings.change": false,
    "audit.view": false,
    "billing.view": false,
  },
  viewer: {
    "inbox.view": true,
    "inbox.reply": false,
    "inbox.assign": false,
    "flows.edit": false,
    "flows.publish": false,
    "members.invite": false,
    "settings.change": false,
    "audit.view": false,
    "billing.view": false,
  },
}

describe("RBAC permissions matrix", () => {
  const matrixCases = OWN_ROLES.flatMap((role) =>
    OWN_ACTIONS.map((action) => ({
      role,
      action,
      expected: EXPECTED_MATRIX[role][action],
    })),
  )

  it.each(matrixCases)("$role × $action => $expected", ({
    role,
    action,
    expected,
  }) => {
    expect(ROLE_PERMISSIONS[role][action]).toBe(expected)
    expect(resolvePermissions(role)[action]).toBe(expected)
    expect(canPerform(role, action)).toBe(expected)
  })
})

describe("permission overrides", () => {
  it("grants an action disallowed by role default when override is true", () => {
    const resolved = resolvePermissions("viewer", {
      "flows.edit": true,
      "billing.view": true,
    })

    expect(resolved["inbox.view"]).toBe(true)
    expect(resolved["flows.edit"]).toBe(true)
    expect(resolved["billing.view"]).toBe(true)
    expect(resolved["flows.publish"]).toBe(false)
    expect(canPerform("viewer", "flows.edit", { "flows.edit": true })).toBe(
      true,
    )
  })

  it("revokes an action allowed by role default when override is false", () => {
    const resolved = resolvePermissions("admin", {
      "billing.view": false,
      "settings.change": false,
    })

    expect(resolved["billing.view"]).toBe(false)
    expect(resolved["settings.change"]).toBe(false)
    expect(resolved["members.invite"]).toBe(true)
    expect(canPerform("admin", "billing.view", { "billing.view": false })).toBe(
      false,
    )
  })

  it("ignores unknown keys and non-boolean override values", () => {
    const resolved = resolvePermissions("viewer", {
      "unknown.action": true,
      "flows.edit": "yes" as unknown as boolean,
    })

    expect(resolved).toEqual(ROLE_PERMISSIONS.viewer)
  })
})

describe("unknown role/action safe-false", () => {
  it("returns false for unknown roles in canPerform and all-false in resolvePermissions", () => {
    expect(canPerform("superadmin", "inbox.view")).toBe(false)
    expect(canPerform("", "inbox.view", { "inbox.view": true })).toBe(false)

    const resolved = resolvePermissions("superadmin", { "inbox.view": true })
    for (const action of OWN_ACTIONS) {
      expect(resolved[action]).toBe(false)
    }
  })

  it("returns false for unknown actions", () => {
    expect(canPerform("owner", "workspace.delete")).toBe(false)
    expect(
      canPerform("owner", "workspace.delete", {
        "workspace.delete": true,
      } as Partial<Record<string, boolean>>),
    ).toBe(false)
  })
})
