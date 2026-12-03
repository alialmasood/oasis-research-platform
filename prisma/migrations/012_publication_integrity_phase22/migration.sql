-- Phase 2.2 extended: publication integrity status (independent of type)
-- Localhost only. Does NOT modify migrations 008–011.

ALTER TABLE "researcher_external_works"
  ADD COLUMN IF NOT EXISTS "publication_integrity_status" TEXT;

ALTER TABLE "researcher_external_works"
  ADD COLUMN IF NOT EXISTS "publication_integrity_confidence" DOUBLE PRECISION;

ALTER TABLE "researcher_external_works"
  ADD COLUMN IF NOT EXISTS "publication_integrity_notes" TEXT;

ALTER TABLE "researcher_external_works"
  ADD COLUMN IF NOT EXISTS "provider_is_retracted" BOOLEAN;
