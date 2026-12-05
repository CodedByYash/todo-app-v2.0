-- UI revamp: task description/completion time, notification kinds, calendar
-- feed token, personal access tokens and webhooks.

-- Task
ALTER TABLE "Task" ADD COLUMN "description" TEXT,
ADD COLUMN "completedAt" TIMESTAMP(3);

-- Existing completed tasks: best guess is their last update.
UPDATE "Task" SET "completedAt" = "updatedAt" WHERE "completed" = true AND "completedAt" IS NULL;

CREATE INDEX "Task_userId_completedAt_idx" ON "Task"("userId", "completedAt");
CREATE INDEX "Task_workspaceId_dueDate_idx" ON "Task"("workspaceId", "dueDate");

-- Notification
ALTER TABLE "Notification" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'info',
ADD COLUMN "href" TEXT;

-- UserPreference
ALTER TABLE "UserPreference" ADD COLUMN "calendarToken" TEXT;
CREATE UNIQUE INDEX "UserPreference_calendarToken_key" ON "UserPreference"("calendarToken");

-- ApiToken
CREATE TABLE "ApiToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hashedToken" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ApiToken_hashedToken_key" ON "ApiToken"("hashedToken");
CREATE INDEX "ApiToken_userId_idx" ON "ApiToken"("userId");
ALTER TABLE "ApiToken" ADD CONSTRAINT "ApiToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Webhook
CREATE TABLE "Webhook" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "events" TEXT[],
    "secret" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastStatus" INTEGER,
    "lastDeliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Webhook_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Webhook_userId_idx" ON "Webhook"("userId");
ALTER TABLE "Webhook" ADD CONSTRAINT "Webhook_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
