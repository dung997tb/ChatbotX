CREATE TABLE "own_member_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspaceId" bigint NOT NULL,
	"userId" bigint NOT NULL,
	"role" text NOT NULL,
	"permissions" jsonb,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "own_conversation_team_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspaceId" bigint NOT NULL,
	"conversationId" text NOT NULL,
	"teamId" uuid,
	"assigneeUserId" bigint,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "own_inbox_team_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"teamId" uuid NOT NULL,
	"userId" bigint NOT NULL,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "own_inbox_teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"workspaceId" bigint NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "own_member_roles_workspace_id_user_id_key" ON "own_member_roles" ("workspaceId","userId");--> statement-breakpoint
CREATE INDEX "own_member_roles_workspace_id_idx" ON "own_member_roles" ("workspaceId");--> statement-breakpoint
CREATE UNIQUE INDEX "own_conversation_team_assignments_workspace_id_conversation_id_key" ON "own_conversation_team_assignments" ("workspaceId","conversationId");--> statement-breakpoint
CREATE INDEX "own_conversation_team_assignments_workspace_id_team_id_idx" ON "own_conversation_team_assignments" ("workspaceId","teamId");--> statement-breakpoint
CREATE INDEX "own_conversation_team_assignments_team_id_idx" ON "own_conversation_team_assignments" ("teamId");--> statement-breakpoint
CREATE UNIQUE INDEX "own_inbox_team_members_team_id_user_id_key" ON "own_inbox_team_members" ("teamId","userId");--> statement-breakpoint
CREATE INDEX "own_inbox_teams_workspace_id_idx" ON "own_inbox_teams" ("workspaceId");--> statement-breakpoint
ALTER TABLE "own_conversation_team_assignments" ADD CONSTRAINT "own_conversation_team_assignments_xG6wVyM2EK71_fkey" FOREIGN KEY ("teamId") REFERENCES "own_inbox_teams"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "own_inbox_team_members" ADD CONSTRAINT "own_inbox_team_members_teamId_own_inbox_teams_id_fkey" FOREIGN KEY ("teamId") REFERENCES "own_inbox_teams"("id") ON DELETE CASCADE;