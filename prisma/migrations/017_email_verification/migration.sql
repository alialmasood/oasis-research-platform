-- Email ownership verification for self-registered accounts (additive only).
-- Existing accounts have no row here and are not affected.

CREATE TABLE IF NOT EXISTS "email_verifications" (
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verified_at" TIMESTAMP(3),
    CONSTRAINT "email_verifications_pkey" PRIMARY KEY ("user_id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'email_verifications_user_id_fkey'
  ) THEN
    ALTER TABLE "email_verifications"
      ADD CONSTRAINT "email_verifications_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
