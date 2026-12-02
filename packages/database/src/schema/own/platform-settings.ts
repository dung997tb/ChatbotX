import { sql } from "drizzle-orm"
import {
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { timestampConfig } from "../../partials/shared"

/**
 * Clean-room key-value store for platform-wide settings managed by own modules.
 */
export const ownPlatformSettingsModel = pgTable(
  "own_platform_settings",
  {
    id: uuid().primaryKey().defaultRandom(),
    key: text().notNull(),
    value: jsonb(),
    createdAt: timestamp(timestampConfig).defaultNow().notNull(),
    updatedAt: timestamp(timestampConfig)
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`CURRENT_TIMESTAMP`),
  },
  (table) => [uniqueIndex("own_platform_settings_key_key").on(table.key)],
)
