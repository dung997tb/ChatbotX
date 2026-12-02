# OWN-PATCHES

Clean-room own additions live in `apps/builder/src/own/`, `packages/database/src/schema/own/`, `apps/builder/src/app/api/own/`, `packages/database/drizzle/20261202223940_own_platform_settings/`, `packages/database/drizzle/20261202224719_own_audit_entries/`, and this `OWN-PATCHES.md` file.

Pre-existing core files modified:

| Path | Reason |
| --- | --- |
| `packages/database/src/schema/index.ts` | Added single `export * from "./own"` barrel line to register `own_platform_settings` and `own_audit_entries` schemas |
