-- Phase 4: Web Push / FCM device registration (additive, non-destructive)

CREATE TABLE IF NOT EXISTS "push_devices" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "device_id" TEXT NOT NULL,
  "fcm_token" TEXT NOT NULL,
  "user_agent" TEXT,
  "platform" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "push_devices_user_id_device_id_key"
  ON "push_devices"("user_id", "device_id");

CREATE UNIQUE INDEX IF NOT EXISTS "push_devices_fcm_token_key"
  ON "push_devices"("fcm_token");

CREATE INDEX IF NOT EXISTS "push_devices_user_id_is_active_idx"
  ON "push_devices"("user_id", "is_active");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'push_devices_user_id_fkey'
  ) THEN
    ALTER TABLE "push_devices"
      ADD CONSTRAINT "push_devices_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
