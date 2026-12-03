-- Research Intelligence Engine Phase 2 hardening
-- Additive / reshape of empty Phase-1 intelligence tables only.
-- Does NOT drop legacy application tables or mutate researcher production data columns.

-- New enums
DO $$ BEGIN
  CREATE TYPE "SourceAvailabilityKind" AS ENUM (
    'AVAILABLE', 'UNAVAILABLE', 'ERROR', 'RATE_LIMITED', 'UNSUPPORTED', 'PARTIAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WorkIdentityAliasKind" AS ENUM (
    'DOI', 'OPENALEX_WORK', 'SEMANTIC_SCHOLAR_PAPER', 'ORCID_PUT_CODE', 'SCOPUS_EID', 'TITLE_YEAR_FP'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ResearchIntelligenceMode" AS ENUM ('LEGACY', 'SHADOW', 'CACHE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Reshape external works: rename stable_work_key → canonical_alias_key; add quarantined
DO $$ BEGIN
  ALTER TABLE "researcher_external_works"
    RENAME COLUMN "stable_work_key" TO "canonical_alias_key";
EXCEPTION
  WHEN undefined_column THEN NULL;
  WHEN duplicate_column THEN NULL;
END $$;

ALTER TABLE "researcher_external_works"
  ADD COLUMN IF NOT EXISTS "quarantined" BOOLEAN NOT NULL DEFAULT false;

-- Recreate unique index name if renamed
DROP INDEX IF EXISTS "researcher_external_works_user_id_stable_work_key_key";
CREATE UNIQUE INDEX IF NOT EXISTS "researcher_external_works_user_id_canonical_alias_key_key"
  ON "researcher_external_works"("user_id", "canonical_alias_key");

-- Partial unique: normalized DOI per researcher when present
CREATE UNIQUE INDEX IF NOT EXISTS "researcher_external_works_user_normalized_doi_uidx"
  ON "researcher_external_works"("user_id", "normalized_doi")
  WHERE "normalized_doi" IS NOT NULL;

-- Non-negative checks on works/metrics
DO $$ BEGIN
  ALTER TABLE "researcher_external_works"
    ADD CONSTRAINT "researcher_external_works_year_nonneg_chk"
    CHECK ("year" IS NULL OR "year" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "researcher_metric_values"
    ADD CONSTRAINT "researcher_metric_values_value_nonneg_chk"
    CHECK ("value" IS NULL OR "value" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "researcher_bibliometric_profiles"
    ADD CONSTRAINT "researcher_bibliometric_profiles_coverage_chk"
    CHECK (
      "citation_coverage_percent" IS NULL
      OR ("citation_coverage_percent" >= 0 AND "citation_coverage_percent" <= 100)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "researcher_bibliometric_profiles"
    ADD CONSTRAINT "researcher_bibliometric_profiles_counts_nonneg_chk"
    CHECK (
      "extracted_works_count" >= 0
      AND "accepted_works_count" >= 0
      AND "needs_review_count" >= 0
      AND "rejected_works_count" >= 0
      AND "known_citations_count" >= 0
      AND "unknown_citations_count" >= 0
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Work sources: citations non-negative + partial unique external id
DO $$ BEGIN
  ALTER TABLE "researcher_external_work_sources"
    ADD CONSTRAINT "researcher_external_work_sources_citations_nonneg_chk"
    CHECK ("citations" IS NULL OR "citations" >= 0);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_external_work_sources_user_source_ext_uidx"
  ON "researcher_external_work_sources"("user_id", "source", "external_work_id")
  WHERE "external_work_id" IS NOT NULL;

-- Enforce WorkSource.user_id matches parent work.user_id
CREATE OR REPLACE FUNCTION research_intel_sync_work_source_user()
RETURNS trigger AS $$
DECLARE
  parent_user TEXT;
BEGIN
  SELECT "user_id" INTO parent_user FROM "researcher_external_works" WHERE "id" = NEW."work_id";
  IF parent_user IS NULL THEN
    RAISE EXCEPTION 'work_source parent work missing';
  END IF;
  IF NEW."user_id" IS DISTINCT FROM parent_user THEN
    RAISE EXCEPTION 'work_source user_id must match parent work user_id';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_research_intel_work_source_user ON "researcher_external_work_sources";
CREATE TRIGGER trg_research_intel_work_source_user
  BEFORE INSERT OR UPDATE ON "researcher_external_work_sources"
  FOR EACH ROW EXECUTE PROCEDURE research_intel_sync_work_source_user();

-- Enforce matched research ownership
CREATE OR REPLACE FUNCTION research_intel_check_matched_research_owner()
RETURNS trigger AS $$
DECLARE
  owner_id TEXT;
BEGIN
  IF NEW."matched_research_id" IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT "researcher_id" INTO owner_id FROM "research" WHERE "id" = NEW."matched_research_id";
  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'matched_research_id not found';
  END IF;
  IF owner_id IS DISTINCT FROM NEW."user_id" THEN
    RAISE EXCEPTION 'matched_research_id owned by another researcher';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_research_intel_matched_research_owner ON "researcher_external_works";
CREATE TRIGGER trg_research_intel_matched_research_owner
  BEFORE INSERT OR UPDATE OF "matched_research_id", "user_id" ON "researcher_external_works"
  FOR EACH ROW EXECUTE PROCEDURE research_intel_check_matched_research_owner();

-- One ACTIVE identity binding per (user, kind)
CREATE UNIQUE INDEX IF NOT EXISTS "researcher_identity_bindings_active_kind_uidx"
  ON "researcher_identity_bindings"("user_id", "kind")
  WHERE "status" = 'ACTIVE';

-- Work identity aliases
CREATE TABLE IF NOT EXISTS "researcher_work_identity_aliases" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "work_id" TEXT NOT NULL,
  "kind" "WorkIdentityAliasKind" NOT NULL,
  "value" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "researcher_work_identity_aliases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_work_identity_aliases_user_id_kind_value_key"
  ON "researcher_work_identity_aliases"("user_id", "kind", "value");

CREATE INDEX IF NOT EXISTS "researcher_work_identity_aliases_work_id_idx"
  ON "researcher_work_identity_aliases"("work_id");

DO $$ BEGIN
  ALTER TABLE "researcher_work_identity_aliases"
    ADD CONSTRAINT "researcher_work_identity_aliases_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "researcher_work_identity_aliases"
    ADD CONSTRAINT "researcher_work_identity_aliases_work_id_fkey"
    FOREIGN KEY ("work_id") REFERENCES "researcher_external_works"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Reshape decisions: stable_work_key → work_id
ALTER TABLE "researcher_work_decisions"
  ADD COLUMN IF NOT EXISTS "work_id" TEXT;

-- Drop old unique on stable_work_key if present
DROP INDEX IF EXISTS "researcher_work_decisions_user_id_stable_work_key_key";

-- Safety guard (never published before): refuse DROP if legacy decisions are not backfilled.
-- Fails loudly instead of silently discarding researcher decisions.
DO $$
DECLARE
  legacy_col_exists BOOLEAN;
  unmigrated INT := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'researcher_work_decisions'
      AND column_name = 'stable_work_key'
  ) INTO legacy_col_exists;

  IF legacy_col_exists THEN
    SELECT COUNT(*) INTO unmigrated
    FROM "researcher_work_decisions"
    WHERE "work_id" IS NULL;

    IF unmigrated > 0 THEN
      RAISE EXCEPTION
        'Migration 009 aborted: % researcher_work_decisions row(s) still lack work_id while stable_work_key exists. Backfill work_id before DROP to preserve decisions.',
        unmigrated;
    END IF;

    ALTER TABLE "researcher_work_decisions" DROP COLUMN "stable_work_key";
  END IF;
END $$;

-- work_id required going forward (empty table locally)
DO $$ BEGIN
  ALTER TABLE "researcher_work_decisions" ALTER COLUMN "work_id" SET NOT NULL;
EXCEPTION WHEN others THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_work_decisions_work_id_key"
  ON "researcher_work_decisions"("work_id");

DO $$ BEGIN
  ALTER TABLE "researcher_work_decisions"
    ADD CONSTRAINT "researcher_work_decisions_work_id_fkey"
    FOREIGN KEY ("work_id") REFERENCES "researcher_external_works"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Source sync state
CREATE TABLE IF NOT EXISTS "researcher_source_sync_states" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "source" "BibliometricSourceKind" NOT NULL,
  "availability" "SourceAvailabilityKind" NOT NULL DEFAULT 'UNAVAILABLE',
  "external_author_id" TEXT,
  "last_attempt_at" TIMESTAMP(3),
  "last_successful_sync_at" TIMESTAMP(3),
  "last_error_code" TEXT,
  "sanitized_error" TEXT,
  "retry_after" TIMESTAMP(3),
  "completeness" "MetricCompletenessKind" NOT NULL DEFAULT 'UNKNOWN',
  "truncation_status" "TruncationStatus" NOT NULL DEFAULT 'UNKNOWN',
  "identity_epoch" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_source_sync_states_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_source_sync_states_user_id_source_key"
  ON "researcher_source_sync_states"("user_id", "source");

CREATE INDEX IF NOT EXISTS "researcher_source_sync_states_user_id_identity_epoch_idx"
  ON "researcher_source_sync_states"("user_id", "identity_epoch");

CREATE INDEX IF NOT EXISTS "researcher_source_sync_states_availability_retry_after_idx"
  ON "researcher_source_sync_states"("availability", "retry_after");

DO $$ BEGIN
  ALTER TABLE "researcher_source_sync_states"
    ADD CONSTRAINT "researcher_source_sync_states_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Snapshot monthly dedupe: immutable month bucket (timestamp without TZ)
-- Application also guards via snapshotPolicy; this prevents concurrent duplicates.
CREATE UNIQUE INDEX IF NOT EXISTS "researcher_source_metric_snapshots_monthly_uidx"
  ON "researcher_source_metric_snapshots" (
    "user_id",
    "source",
    (date_trunc('month', "captured_at"))
  )
  WHERE "capture_reason" = 'MONTHLY';

-- Completeness coverage check
DO $$ BEGIN
  ALTER TABLE "researcher_data_completeness_snapshots"
    ADD CONSTRAINT "researcher_data_completeness_coverage_chk"
    CHECK (
      "citation_coverage_percent" IS NULL
      OR ("citation_coverage_percent" >= 0 AND "citation_coverage_percent" <= 100)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
