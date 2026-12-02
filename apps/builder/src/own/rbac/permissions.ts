export const OWN_ROLES = [
  "owner",
  "admin",
  "manager",
  "agent",
  "viewer",
] as const

export type OwnRole = (typeof OWN_ROLES)[number]

export const OWN_ACTIONS = [
  "inbox.view",
  "inbox.reply",
  "inbox.assign",
  "flows.edit",
  "flows.publish",
  "members.invite",
  "settings.change",
  "audit.view",
  "billing.view",
] as const

export type OwnAction = (typeof OWN_ACTIONS)[number]

export type OwnPermissions = Record<OwnAction, boolean>
export type OwnPermissionOverrides = Partial<Record<OwnAction, boolean>>

export const ROLE_PERMISSIONS: Record<OwnRole, OwnPermissions> = {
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

const ROLE_SET: ReadonlySet<string> = new Set(OWN_ROLES)
const ACTION_SET: ReadonlySet<string> = new Set(OWN_ACTIONS)

const EMPTY_PERMISSIONS: OwnPermissions = {
  "inbox.view": false,
  "inbox.reply": false,
  "inbox.assign": false,
  "flows.edit": false,
  "flows.publish": false,
  "members.invite": false,
  "settings.change": false,
  "audit.view": false,
  "billing.view": false,
}

export function isOwnRole(value: unknown): value is OwnRole {
  return typeof value === "string" && ROLE_SET.has(value)
}

export function isOwnAction(value: unknown): value is OwnAction {
  return typeof value === "string" && ACTION_SET.has(value)
}

/**
 * Resolves effective action permissions for a role plus optional per-member
 * overrides. Unknown roles safely resolve to all `false`.
 */
export function resolvePermissions(
  role: string,
  overrides?: Partial<Record<string, boolean>> | null,
): OwnPermissions {
  if (!isOwnRole(role)) {
    return { ...EMPTY_PERMISSIONS }
  }

  const resolved: OwnPermissions = { ...ROLE_PERMISSIONS[role] }

  if (
    typeof overrides === "object" &&
    overrides !== null &&
    !Array.isArray(overrides)
  ) {
    for (const action of OWN_ACTIONS) {
      const override = overrides[action]
      if (typeof override === "boolean") {
        resolved[action] = override
      }
    }
  }

  return resolved
}

/**
 * Evaluates whether `role` (with optional overrides) may perform `action`.
 * Returns `false` for unknown roles or unknown actions.
 */
export function canPerform(
  role: string,
  action: string,
  overrides?: Partial<Record<string, boolean>> | null,
): boolean {
  if (!(isOwnRole(role) && isOwnAction(action))) {
    return false
  }
  return resolvePermissions(role, overrides)[action] === true
}
