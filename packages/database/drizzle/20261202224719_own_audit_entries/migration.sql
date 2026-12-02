CREATE TABLE "own_audit_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspaceId" bigint,
	"actorUserId" text,
	"actorEmail" text,
	"action" text NOT NULL,
	"targetType" text,
	"targetId" text,
	"metadata" jsonb,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "own_audit_entries_workspace_id_created_at_idx" ON "own_audit_entries" ("workspaceId","createdAt");--> statement-breakpoint
CREATE INDEX "own_audit_entries_created_at_idx" ON "own_audit_entries" ("createdAt");