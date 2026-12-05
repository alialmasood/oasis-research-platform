-- Phase 3: Administrative notification send history + idempotency
-- Additive only: CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS
-- No DROP / TRUNCATE / data deletion.

CREATE TABLE IF NOT EXISTS "admin_notification_campaigns" (
  "id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "admin_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "audience_type" TEXT NOT NULL,
  "audience_label_ar" TEXT NOT NULL,
  "audience_meta" JSONB,
  "target_count" INTEGER NOT NULL DEFAULT 0,
  "success_count" INTEGER NOT NULL DEFAULT 0,
  "failed_count" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "admin_notification_campaigns_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "admin_notification_campaigns_idempotency_key_key"
  ON "admin_notification_campaigns"("idempotency_key");

CREATE INDEX IF NOT EXISTS "admin_notification_campaigns_created_at_id_idx"
  ON "admin_notification_campaigns"("created_at", "id");

CREATE INDEX IF NOT EXISTS "admin_notification_campaigns_admin_id_created_at_idx"
  ON "admin_notification_campaigns"("admin_id", "created_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admin_notification_campaigns_admin_id_fkey'
  ) THEN
    ALTER TABLE "admin_notification_campaigns"
      ADD CONSTRAINT "admin_notification_campaigns_admin_id_fkey"
      FOREIGN KEY ("admin_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
