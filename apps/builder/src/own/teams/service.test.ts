// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  const limitMock = vi.fn()
  const orderByMock = vi.fn()
  const whereMock = vi.fn(() => ({
    limit: limitMock,
    orderBy: orderByMock,
  }))
  const fromMock = vi.fn(() => ({ where: whereMock }))
  const selectMock = vi.fn(() => ({ from: fromMock }))

  const insertReturningMock = vi.fn()
  const onConflictDoUpdateMock = vi.fn(() => ({
    returning: insertReturningMock,
  }))
  const onConflictDoNothingMock = vi.fn(() => ({
    returning: insertReturningMock,
  }))
  const valuesMock = vi.fn(() => ({
    returning: insertReturningMock,
    onConflictDoUpdate: onConflictDoUpdateMock,
    onConflictDoNothing: onConflictDoNothingMock,
  }))
  const insertMock = vi.fn(() => ({ values: valuesMock }))

  const deleteReturningMock = vi.fn()
  const deleteWhereMock = vi.fn(() => ({ returning: deleteReturningMock }))
  const deleteMock = vi.fn(() => ({ where: deleteWhereMock }))

  return {
    andMock: vi.fn((...args: unknown[]) => ({ type: "and", args })),
    ascMock: vi.fn((col: unknown) => ({ type: "asc", col })),
    descMock: vi.fn((col: unknown) => ({ type: "desc", col })),
    eqMock: vi.fn((col: unknown, val: unknown) => ({ type: "eq", col, val })),
    sqlMock: vi.fn((strings: TemplateStringsArray) => strings.join("")),
    selectMock,
    fromMock,
    whereMock,
    limitMock,
    orderByMock,
    insertMock,
    valuesMock,
    onConflictDoUpdateMock,
    onConflictDoNothingMock,
    insertReturningMock,
    deleteMock,
    deleteWhereMock,
    deleteReturningMock,
    assertOwnPermissionMock: vi.fn(),
    getMembershipMock: vi.fn(),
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
    delete: mocks.deleteMock,
  },
  desc: mocks.descMock,
  eq: mocks.eqMock,
  sql: mocks.sqlMock,
}))
vi.mock("@chatbotx.io/database/schema", () => ({
  ownInboxTeamsModel: {
    id: "oit.id",
    workspaceId: "oit.workspaceId",
    createdAt: "oit.createdAt",
  },
  ownInboxTeamMembersModel: {
    id: "oitm.id",
    teamId: "oitm.teamId",
    userId: "oitm.userId",
  },
  ownConversationTeamAssignmentsModel: {
    id: "octa.id",
    workspaceId: "octa.workspaceId",
    conversationId: "octa.conversationId",
    teamId: "octa.teamId",
    updatedAt: "octa.updatedAt",
  },
}))
vi.mock("@/own/audit/service", () => ({
  recordAudit: mocks.recordAuditMock,
}))
vi.mock("@/own/rbac/service", async () => {
  const actual =
    await vi.importActual<typeof import("@/own/rbac/service")>(
      "@/own/rbac/service",
    )
  return {
    OwnPermissionError: actual.OwnPermissionError,
    assertOwnPermission: mocks.assertOwnPermissionMock,
    getMembership: mocks.getMembershipMock,
  }
})

import { OwnPermissionError } from "@/own/rbac/service"
import {
  addTeamMember,
  assignConversation,
  createTeam,
  listAssignments,
  listTeams,
  removeTeamMember,
  TeamNotFoundError,
  TeamValidationError,
} from "./service"

const TEAM_UUID = "11111111-1111-4111-8111-111111111111"

describe("teams service", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.assertOwnPermissionMock.mockResolvedValue({ "inbox.assign": true })
    mocks.recordAuditMock.mockResolvedValue(true)
  })

  describe("createTeam", () => {
    it("rejects empty or oversized names before calling permission/db", async () => {
      await expect(
        createTeam("1", "100", { name: "   " }),
      ).rejects.toBeInstanceOf(TeamValidationError)
      await expect(
        createTeam("1", "100", { name: "a".repeat(81) }),
      ).rejects.toBeInstanceOf(TeamValidationError)
      expect(mocks.assertOwnPermissionMock).not.toHaveBeenCalled()
    })

    it("propagates OwnPermissionError when actor lacks inbox.assign", async () => {
      mocks.assertOwnPermissionMock.mockRejectedValueOnce(
        new OwnPermissionError(
          "Missing permission",
          "FORBIDDEN",
          "inbox.assign",
        ),
      )

      await expect(
        createTeam("2", "100", { name: "Support" }),
      ).rejects.toBeInstanceOf(OwnPermissionError)
      expect(mocks.insertMock).not.toHaveBeenCalled()
    })

    it("creates the team and records own.team.created audit event", async () => {
      const created = {
        id: TEAM_UUID,
        workspaceId: "100",
        name: "Support",
        description: "Tier 1",
      }
      mocks.insertReturningMock.mockResolvedValueOnce([created])

      const team = await createTeam("1", "100", {
        name: "  Support ",
        description: " Tier 1 ",
      })

      expect(team).toEqual(created)
      expect(mocks.assertOwnPermissionMock).toHaveBeenCalledWith(
        "100",
        "1",
        "inbox.assign",
      )
      expect(mocks.valuesMock).toHaveBeenCalledWith({
        workspaceId: "100",
        name: "Support",
        description: "Tier 1",
      })
      expect(mocks.recordAuditMock).toHaveBeenCalledWith({
        workspaceId: "100",
        actorUserId: "1",
        action: "own.team.created",
        targetType: "inbox_team",
        targetId: TEAM_UUID,
        metadata: { name: "Support" },
      })
    })
  })

  describe("listTeams", () => {
    it("scopes the query by workspaceId", async () => {
      const teams = [{ id: TEAM_UUID, workspaceId: "100", name: "Support" }]
      mocks.orderByMock.mockResolvedValueOnce(teams)

      await expect(listTeams("100")).resolves.toEqual(teams)
      expect(mocks.eqMock).toHaveBeenCalledWith("oit.workspaceId", "100")
    })
  })

  describe("addTeamMember & removeTeamMember", () => {
    it("treats a teamId from another workspace (or invalid UUID) as TeamNotFoundError", async () => {
      await expect(
        addTeamMember("1", "100", "not-a-uuid", "2"),
      ).rejects.toBeInstanceOf(TeamNotFoundError)

      mocks.limitMock.mockResolvedValueOnce([])
      await expect(
        addTeamMember("1", "100", TEAM_UUID, "2"),
      ).rejects.toBeInstanceOf(TeamNotFoundError)
      expect(mocks.eqMock).toHaveBeenCalledWith("oit.id", TEAM_UUID)
      expect(mocks.eqMock).toHaveBeenCalledWith("oit.workspaceId", "100")
    })

    it("rejects adding a user who is not a workspace member", async () => {
      mocks.limitMock.mockResolvedValueOnce([
        { id: TEAM_UUID, workspaceId: "100" },
      ])
      mocks.getMembershipMock.mockResolvedValueOnce(null)

      await expect(
        addTeamMember("1", "100", TEAM_UUID, "999"),
      ).rejects.toBeInstanceOf(TeamValidationError)
    })

    it("adds a valid workspace member to a workspace team", async () => {
      const row = { id: "tm-1", teamId: TEAM_UUID, userId: "2" }
      mocks.limitMock.mockResolvedValueOnce([
        { id: TEAM_UUID, workspaceId: "100" },
      ])
      mocks.getMembershipMock.mockResolvedValueOnce({ userId: "2" })
      mocks.insertReturningMock.mockResolvedValueOnce([row])

      await expect(addTeamMember("1", "100", TEAM_UUID, "2")).resolves.toEqual(
        row,
      )
      expect(mocks.recordAuditMock).toHaveBeenCalledWith(
        expect.objectContaining({ action: "own.team.member_added" }),
      )
    })

    it("removes a member from a workspace-scoped team", async () => {
      mocks.limitMock.mockResolvedValueOnce([
        { id: TEAM_UUID, workspaceId: "100" },
      ])
      mocks.deleteReturningMock.mockResolvedValueOnce([{ id: "tm-1" }])

      await expect(
        removeTeamMember("1", "100", TEAM_UUID, "2"),
      ).resolves.toEqual({ removed: true })
    })
  })

  describe("assignConversation & listAssignments", () => {
    it("rejects assigning a conversation to a team outside the workspace", async () => {
      mocks.limitMock.mockResolvedValueOnce([])

      await expect(
        assignConversation("1", "100", "conv-1", { teamId: TEAM_UUID }),
      ).rejects.toBeInstanceOf(TeamNotFoundError)
      expect(mocks.insertMock).not.toHaveBeenCalled()
    })

    it("rejects assigning a conversation to a user outside the workspace", async () => {
      mocks.getMembershipMock.mockResolvedValueOnce(null)

      await expect(
        assignConversation("1", "100", "conv-1", { assigneeUserId: "999" }),
      ).rejects.toBeInstanceOf(TeamValidationError)
      expect(mocks.insertMock).not.toHaveBeenCalled()
    })

    it("upserts conversation assignment scoped by workspaceId", async () => {
      const saved = {
        id: "a-1",
        workspaceId: "100",
        conversationId: "conv-1",
        teamId: TEAM_UUID,
        assigneeUserId: "2",
      }
      mocks.limitMock.mockResolvedValueOnce([
        { id: TEAM_UUID, workspaceId: "100" },
      ])
      mocks.getMembershipMock.mockResolvedValueOnce({ userId: "2" })
      mocks.insertReturningMock.mockResolvedValueOnce([saved])

      const result = await assignConversation("1", "100", "conv-1", {
        teamId: TEAM_UUID,
        assigneeUserId: "2",
      })

      expect(result).toEqual(saved)
      expect(mocks.recordAuditMock).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "own.conversation.assigned",
          targetId: "conv-1",
        }),
      )
    })

    it("returns empty array without error when filtering listAssignments by invalid teamId", async () => {
      await expect(
        listAssignments("100", { teamId: "not-a-uuid" }),
      ).resolves.toEqual([])
      expect(mocks.selectMock).not.toHaveBeenCalled()
    })

    it("scopes listAssignments by workspaceId and optional teamId", async () => {
      const rows = [
        {
          id: "a-1",
          workspaceId: "100",
          conversationId: "conv-1",
          teamId: TEAM_UUID,
        },
      ]
      mocks.orderByMock.mockResolvedValueOnce(rows)

      await expect(
        listAssignments("100", { teamId: TEAM_UUID }),
      ).resolves.toEqual(rows)
      expect(mocks.eqMock).toHaveBeenCalledWith("octa.workspaceId", "100")
      expect(mocks.eqMock).toHaveBeenCalledWith("octa.teamId", TEAM_UUID)
    })
  })
})
