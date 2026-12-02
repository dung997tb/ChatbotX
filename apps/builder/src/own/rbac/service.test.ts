// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  const limitMock = vi.fn()
  const orderByMock = vi.fn()
  const whereMock = vi.fn(() => ({
    limit: limitMock,
    orderBy: orderByMock,
  }))
  const leftJoinMock = vi.fn(() => ({ where: whereMock }))
  const innerJoinMock = vi.fn(() => ({ leftJoin: leftJoinMock }))
  const fromMock = vi.fn(() => ({
    where: whereMock,
    innerJoin: innerJoinMock,
  }))
  const selectMock = vi.fn(() => ({ from: fromMock }))

  const returningMock = vi.fn()
  const onConflictDoUpdateMock = vi.fn(() => ({ returning: returningMock }))
  const valuesMock = vi.fn(() => ({
    onConflictDoUpdate: onConflictDoUpdateMock,
  }))
  const insertMock = vi.fn(() => ({ values: valuesMock }))

  return {
    andMock: vi.fn((...args: unknown[]) => ({ type: "and", args })),
    ascMock: vi.fn((col: unknown) => ({ type: "asc", col })),
    eqMock: vi.fn((col: unknown, val: unknown) => ({ type: "eq", col, val })),
    sqlMock: vi.fn((strings: TemplateStringsArray) => strings.join("")),
    selectMock,
    fromMock,
    innerJoinMock,
    leftJoinMock,
    whereMock,
    limitMock,
    orderByMock,
    insertMock,
    valuesMock,
    onConflictDoUpdateMock,
    returningMock,
    recordAuditMock: vi.fn(),
  }
})

vi.mock("server-only", () => ({}))
vi.mock("@chatbotx.io/database/client", () => ({
  and: mocks.andMock,
  asc: mocks.ascMock,
  db: {
    select: mocks.selectMock,
    insert: mocks.insertMock,
  },
  eq: mocks.eqMock,
  sql: mocks.sqlMock,
}))
vi.mock("@chatbotx.io/database/schema", () => ({
  workspaceMemberModel: {
    id: "wm.id",
    workspaceId: "wm.workspaceId",
    userId: "wm.userId",
    role: "wm.role",
    createdAt: "wm.createdAt",
  },
  ownMemberRolesModel: {
    id: "omr.id",
    workspaceId: "omr.workspaceId",
    userId: "omr.userId",
    role: "omr.role",
    permissions: "omr.permissions",
  },
  userModel: {
    id: "u.id",
    email: "u.email",
    name: "u.name",
  },
}))
vi.mock("@/own/audit/service", () => ({
  recordAudit: mocks.recordAuditMock,
}))

import { ROLE_PERMISSIONS } from "./permissions"
import {
  assertOwnPermission,
  getEffectivePermissions,
  getEffectiveRole,
  getMembership,
  listMembersWithRoles,
  OwnPermissionError,
  RbacValidationError,
  setMemberRole,
} from "./service"

describe("rbac service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.recordAuditMock.mockResolvedValue(true)
  })

  describe("getMembership", () => {
    it("returns the WorkspaceMember row when found and null otherwise", async () => {
      const row = {
        id: "m-1",
        workspaceId: "100",
        userId: "200",
        role: "owner",
      }
      mocks.limitMock.mockResolvedValueOnce([row])
      await expect(getMembership("100", "200")).resolves.toEqual(row)

      mocks.limitMock.mockResolvedValueOnce([])
      await expect(getMembership("100", "999")).resolves.toBeNull()
    })
  })

  describe("getEffectiveRole", () => {
    it("returns null when the user is not a core workspace member", async () => {
      mocks.limitMock.mockResolvedValueOnce([])
      await expect(getEffectiveRole("100", "999")).resolves.toBeNull()
    })

    it("falls back to core owner -> owner and core agent -> agent when no own row exists", async () => {
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "1", role: "owner" },
        ])
        .mockResolvedValueOnce([])
      await expect(getEffectiveRole("100", "1")).resolves.toBe("owner")

      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "2", role: "agent" },
        ])
        .mockResolvedValueOnce([])
      await expect(getEffectiveRole("100", "2")).resolves.toBe("agent")
    })

    it("prefers the own_member_roles role over the core role", async () => {
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "2", role: "agent" },
        ])
        .mockResolvedValueOnce([{ role: "manager", permissions: null }])
      await expect(getEffectiveRole("100", "2")).resolves.toBe("manager")
    })
  })

  describe("getEffectivePermissions & assertOwnPermission", () => {
    it("merges own role defaults with per-member overrides", async () => {
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "2", role: "agent" },
        ])
        .mockResolvedValueOnce([
          { role: "viewer", permissions: { "flows.edit": true } },
        ])

      const perms = await getEffectivePermissions("100", "2")
      expect(perms).toEqual({
        ...ROLE_PERMISSIONS.viewer,
        "flows.edit": true,
      })
    })

    it("throws OwnPermissionError(NOT_MEMBER) when user is not a member", async () => {
      mocks.limitMock.mockResolvedValueOnce([])

      await expect(
        assertOwnPermission("100", "999", "inbox.view"),
      ).rejects.toMatchObject({
        name: "OwnPermissionError",
        code: "NOT_MEMBER",
      })
    })

    it("throws OwnPermissionError(FORBIDDEN) when role lacks the requested action", async () => {
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "2", role: "agent" },
        ])
        .mockResolvedValueOnce([{ role: "viewer", permissions: null }])

      await expect(
        assertOwnPermission("100", "2", "flows.publish"),
      ).rejects.toBeInstanceOf(OwnPermissionError)
    })

    it("returns permissions when the action is allowed", async () => {
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "1", role: "owner" },
        ])
        .mockResolvedValueOnce([])

      const perms = await assertOwnPermission("100", "1", "members.invite")
      expect(perms["members.invite"]).toBe(true)
    })
  })

  describe("setMemberRole", () => {
    it("rejects invalid role or invalid permission overrides before hitting db", async () => {
      await expect(
        setMemberRole("1", "100", "2", "superadmin"),
      ).rejects.toBeInstanceOf(RbacValidationError)

      await expect(
        setMemberRole("1", "100", "2", "viewer", { "bad.action": true }),
      ).rejects.toBeInstanceOf(RbacValidationError)

      await expect(
        setMemberRole("1", "100", "2", "viewer", { "inbox.view": "yes" }),
      ).rejects.toBeInstanceOf(RbacValidationError)

      expect(mocks.selectMock).not.toHaveBeenCalled()
    })

    it("rejects when actor lacks members.invite permission", async () => {
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "2", role: "agent" },
        ])
        .mockResolvedValueOnce([])

      await expect(
        setMemberRole("2", "100", "3", "viewer"),
      ).rejects.toBeInstanceOf(OwnPermissionError)
      expect(mocks.insertMock).not.toHaveBeenCalled()
    })

    it("rejects when target user is not a core workspace member", async () => {
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "1", role: "owner" },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])

      await expect(
        setMemberRole("1", "100", "999", "viewer"),
      ).rejects.toBeInstanceOf(RbacValidationError)
      expect(mocks.insertMock).not.toHaveBeenCalled()
    })

    it("upserts own_member_roles and records an audit entry when valid", async () => {
      const upserted = {
        id: "role-1",
        workspaceId: "100",
        userId: "2",
        role: "manager",
        permissions: { "billing.view": true },
      }
      mocks.limitMock
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "1", role: "owner" },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { workspaceId: "100", userId: "2", role: "agent" },
        ])
      mocks.returningMock.mockResolvedValueOnce([upserted])

      const result = await setMemberRole("1", "100", "2", "manager", {
        "billing.view": true,
      })

      expect(result).toEqual(upserted)
      expect(mocks.insertMock).toHaveBeenCalledTimes(1)
      expect(mocks.recordAuditMock).toHaveBeenCalledWith({
        workspaceId: "100",
        actorUserId: "1",
        action: "own.rbac.role_updated",
        targetType: "member",
        targetId: "2",
        metadata: {
          role: "manager",
          permissions: { "billing.view": true },
        },
      })
    })
  })

  describe("listMembersWithRoles", () => {
    it("maps joined rows with fallback roles and resolved permissions", async () => {
      const createdAt = new Date("2026-12-01T00:00:00Z")
      mocks.orderByMock.mockResolvedValueOnce([
        {
          id: "m-1",
          workspaceId: "100",
          userId: "1",
          coreRole: "owner",
          createdAt,
          email: "owner@example.com",
          name: "Owner",
          ownRole: null,
          ownPermissions: null,
        },
        {
          id: "m-2",
          workspaceId: "100",
          userId: "2",
          coreRole: "agent",
          createdAt,
          email: "viewer@example.com",
          name: "Viewer",
          ownRole: "viewer",
          ownPermissions: { "inbox.reply": true },
        },
      ])

      const members = await listMembersWithRoles("100")

      expect(members).toHaveLength(2)
      expect(members[0]?.role).toBe("owner")
      expect(members[0]?.permissions).toEqual(ROLE_PERMISSIONS.owner)
      expect(members[1]?.role).toBe("viewer")
      expect(members[1]?.permissions).toEqual({
        ...ROLE_PERMISSIONS.viewer,
        "inbox.reply": true,
      })
    })
  })
})
