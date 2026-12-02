// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => {
  const offsetMock = vi.fn()
  const limitMock = vi.fn(() => ({ offset: offsetMock }))
  const orderByMock = vi.fn(() => ({ limit: limitMock }))
  const whereMock = vi.fn(() => ({ orderBy: orderByMock }))
  const fromMock = vi.fn(() => ({ where: whereMock }))
  const selectMock = vi.fn(() => ({ from: fromMock }))
  const valuesMock = vi.fn()
  const insertMock = vi.fn(() => ({ values: valuesMock }))

  return {
    andMock: vi.fn((...args: unknown[]) => ({ type: "and", args })),
    descMock: vi.fn((col: unknown) => ({ type: "desc", col })),
    eqMock: vi.fn((col: unknown, val: unknown) => ({ type: "eq", col, val })),
    insertMock,
    valuesMock,
    selectMock,
    fromMock,
    whereMock,
    orderByMock,
    limitMock,
    offsetMock,
    loggerErrorMock: vi.fn(),
  }
})

vi.mock("server-only", () => ({}))
vi.mock("@chatbotx.io/database/client", () => ({
  and: mocks.andMock,
  db: {
    insert: mocks.insertMock,
    select: mocks.selectMock,
  },
  desc: mocks.descMock,
  eq: mocks.eqMock,
}))
vi.mock("@chatbotx.io/database/schema", () => ({
  ownAuditEntriesModel: {
    workspaceId: "col:workspaceId",
    actorUserId: "col:actorUserId",
    action: "col:action",
    createdAt: "col:createdAt",
  },
}))
vi.mock("@/lib/log", () => ({
  logger: {
    info: vi.fn(),
    error: mocks.loggerErrorMock,
  },
}))

import { listAuditEntries, recordAudit } from "./service"

describe("recordAudit", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.valuesMock.mockResolvedValue(undefined)
  })

  it("inserts an audit entry with normalized nullable fields and returns true", async () => {
    const ok = await recordAudit({
      action: "own.branding.updated",
      actorUserId: "user-1",
      targetType: "platform_settings",
      targetId: "branding",
    })

    expect(ok).toBe(true)
    expect(mocks.insertMock).toHaveBeenCalledTimes(1)
    expect(mocks.valuesMock).toHaveBeenCalledWith({
      workspaceId: null,
      actorUserId: "user-1",
      actorEmail: null,
      action: "own.branding.updated",
      targetType: "platform_settings",
      targetId: "branding",
      metadata: null,
    })
    expect(mocks.loggerErrorMock).not.toHaveBeenCalled()
  })

  it("preserves explicit workspaceId, actorEmail, and metadata", async () => {
    const ok = await recordAudit({
      workspaceId: "12345",
      actorUserId: "user-2",
      actorEmail: "admin@example.com",
      action: "own.member.invited",
      targetType: "member",
      targetId: "m-1",
      metadata: { role: "admin" },
    })

    expect(ok).toBe(true)
    expect(mocks.valuesMock).toHaveBeenCalledWith({
      workspaceId: "12345",
      actorUserId: "user-2",
      actorEmail: "admin@example.com",
      action: "own.member.invited",
      targetType: "member",
      targetId: "m-1",
      metadata: { role: "admin" },
    })
  })

  it("swallows database errors, logs them via logger.error, and returns false", async () => {
    const dbError = new Error("connection refused")
    mocks.valuesMock.mockRejectedValueOnce(dbError)

    const ok = await recordAudit({
      action: "own.branding.updated",
      actorUserId: "user-1",
    })

    expect(ok).toBe(false)
    expect(mocks.loggerErrorMock).toHaveBeenCalledWith(
      { err: dbError, action: "own.branding.updated" },
      "Failed to record audit entry",
    )
  })
})

describe("listAuditEntries", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.offsetMock.mockResolvedValue([])
  })

  it("queries platform-wide with default limit 50, offset 0, and createdAt desc when filter is empty", async () => {
    const sampleRows = [{ id: "1", action: "own.branding.updated" }]
    mocks.offsetMock.mockResolvedValueOnce(sampleRows)

    const result = await listAuditEntries()

    expect(result).toEqual(sampleRows)
    expect(mocks.eqMock).not.toHaveBeenCalled()
    expect(mocks.andMock).not.toHaveBeenCalled()
    expect(mocks.whereMock).toHaveBeenCalledWith(undefined)
    expect(mocks.descMock).toHaveBeenCalledWith("col:createdAt")
    expect(mocks.limitMock).toHaveBeenCalledWith(50)
    expect(mocks.offsetMock).toHaveBeenCalledWith(0)
  })

  it("restricts to workspaceId when workspaceId is a non-empty string, and ignores null", async () => {
    await listAuditEntries({ workspaceId: "ws-42" })
    expect(mocks.eqMock).toHaveBeenCalledWith("col:workspaceId", "ws-42")
    expect(mocks.andMock).toHaveBeenCalledWith({
      type: "eq",
      col: "col:workspaceId",
      val: "ws-42",
    })

    vi.clearAllMocks()
    await listAuditEntries({ workspaceId: null })
    expect(mocks.eqMock).not.toHaveBeenCalled()
    expect(mocks.whereMock).toHaveBeenCalledWith(undefined)
  })

  it("combines workspaceId, actorUserId, and action filters", async () => {
    await listAuditEntries({
      workspaceId: "ws-99",
      actorUserId: "user-7",
      action: "own.branding.updated",
      limit: 25,
      offset: 10,
    })

    expect(mocks.eqMock).toHaveBeenCalledWith("col:workspaceId", "ws-99")
    expect(mocks.eqMock).toHaveBeenCalledWith("col:actorUserId", "user-7")
    expect(mocks.eqMock).toHaveBeenCalledWith(
      "col:action",
      "own.branding.updated",
    )
    expect(mocks.andMock).toHaveBeenCalledTimes(1)
    expect(mocks.limitMock).toHaveBeenCalledWith(25)
    expect(mocks.offsetMock).toHaveBeenCalledWith(10)
  })

  it("clamps limit to 200 and falls back safely for invalid pagination values", async () => {
    await listAuditEntries({ limit: 500, offset: -5 })
    expect(mocks.limitMock).toHaveBeenCalledWith(200)
    expect(mocks.offsetMock).toHaveBeenCalledWith(0)

    vi.clearAllMocks()
    await listAuditEntries({ limit: 0, offset: Number.NaN })
    expect(mocks.limitMock).toHaveBeenCalledWith(50)
    expect(mocks.offsetMock).toHaveBeenCalledWith(0)
  })
})
