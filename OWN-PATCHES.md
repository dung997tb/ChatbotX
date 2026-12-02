# OWN-PATCHES

Clean-room own additions live in `apps/builder/src/own/`, `packages/database/src/schema/own/`, `apps/builder/src/app/api/own/`, `packages/database/drizzle/20261202223940_own_platform_settings/`, `packages/database/drizzle/20261202224719_own_audit_entries/`, `packages/database/drizzle/20261202230357_own_rbac_and_teams/`, and this `OWN-PATCHES.md` file.

Added own tables (`packages/database/drizzle/20261202230357_own_rbac_and_teams/`):
- `own_member_roles` (`packages/database/src/schema/own/rbac.ts`)
- `own_inbox_teams`, `own_inbox_team_members`, `own_conversation_team_assignments` (`packages/database/src/schema/own/teams.ts`)

Added own RBAC + inbox teams API routes (`apps/builder/src/app/api/own/workspaces/[workspaceId]/`):
- `GET`, `PUT` `/api/own/workspaces/[workspaceId]/members`
- `GET`, `POST` `/api/own/workspaces/[workspaceId]/teams`
- `POST`, `DELETE` `/api/own/workspaces/[workspaceId]/teams/[teamId]/members`
- `GET`, `PUT` `/api/own/workspaces/[workspaceId]/assignments`

Pre-existing core files modified:

| Path | Reason |
| --- | --- |
| `packages/database/src/schema/index.ts` | Added single `export * from "./own"` barrel line to register `own_platform_settings` and `own_audit_entries` schemas |
| `apps/builder/src/app/auth/layout.tsx` | Render `<OwnBrandHeader />` above auth page children (no-op when `OWN_FEATURES_ENABLED` is off) |
| `apps/builder/src/app/layout.tsx` | Override `generateMetadata()` title, description, and favicon from own platform branding when `OWN_FEATURES_ENABLED` is on |
