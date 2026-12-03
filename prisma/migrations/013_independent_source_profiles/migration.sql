-- Independent source-profile cache (additive only; no DROP / no data deletion).
CREATE TABLE IF NOT EXISTS "researcher_source_profile_cache" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "error_code" TEXT,
    "error_message" TEXT,
    "fetched_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "lock_owner_token" TEXT,
    "lock_expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "researcher_source_profile_cache_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_source_profile_cache_user_id_source_key"
  ON "researcher_source_profile_cache"("user_id", "source");

CREATE INDEX IF NOT EXISTS "researcher_source_profile_cache_user_id_external_id_idx"
  ON "researcher_source_profile_cache"("user_id", "external_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'researcher_source_profile_cache_user_id_fkey'
  ) THEN
    ALTER TABLE "researcher_source_profile_cache"
      ADD CONSTRAINT "researcher_source_profile_cache_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
