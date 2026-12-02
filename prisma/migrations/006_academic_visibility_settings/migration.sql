-- Phase 2: Academic visibility settings (additive only — no data loss)

CREATE TABLE IF NOT EXISTS "academic_visibility_settings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "sections" JSONB NOT NULL DEFAULT '{}',
    "show_avatar" BOOLEAN NOT NULL DEFAULT true,
    "show_institutional_email" BOOLEAN NOT NULL DEFAULT true,
    "phone_consent" BOOLEAN NOT NULL DEFAULT false,
    "phone_consent_at" TIMESTAMP(3),
    "phone_consent_revoked_at" TIMESTAMP(3),
    "date_of_birth_consent" BOOLEAN NOT NULL DEFAULT false,
    "date_of_birth_consent_at" TIMESTAMP(3),
    "date_of_birth_consent_revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "academic_visibility_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "academic_visibility_settings_user_id_key"
  ON "academic_visibility_settings"("user_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'academic_visibility_settings_user_id_fkey'
  ) THEN
    ALTER TABLE "academic_visibility_settings"
      ADD CONSTRAINT "academic_visibility_settings_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
