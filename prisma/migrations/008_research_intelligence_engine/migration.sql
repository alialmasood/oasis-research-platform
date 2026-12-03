-- Research Intelligence Engine (Phase 1)
-- Additive only: new enums/tables. No drops. No backfill. No changes to existing columns.

-- Enums
DO $$ BEGIN
  CREATE TYPE "BibliometricSourceKind" AS ENUM (
    'SCOPUS',
    'OPENALEX',
    'SEMANTIC_SCHOLAR',
    'ORCID',
    'OASIS_CALCULATED',
    'WEB_OF_SCIENCE',
    'GOOGLE_SCHOLAR'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MetricKey" AS ENUM (
    'PUBLICATIONS_COUNT',
    'CITATIONS_COUNT',
    'H_INDEX',
    'I10_INDEX'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MetricOriginKind" AS ENUM (
    'PROVIDER_REPORTED',
    'LOCALLY_CALCULATED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MetricCompletenessKind" AS ENUM (
    'FULL',
    'PARTIAL',
    'LOWER_BOUND',
    'UNKNOWN',
    'UNAVAILABLE'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "TruncationStatus" AS ENUM (
    'NOT_TRUNCATED',
    'TRUNCATED',
    'UNKNOWN'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ExternalWorkReviewStatus" AS ENUM (
    'AUTO_ACCEPTED',
    'NEEDS_REVIEW',
    'CONFIRMED_BY_USER',
    'REJECTED_BY_USER'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "WorkDecisionKind" AS ENUM (
    'CONFIRMED',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "BibliometricSyncStatus" AS ENUM (
    'IDLE',
    'PENDING',
    'RUNNING',
    'SUCCEEDED',
    'FAILED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MetricsSyncJobStatus" AS ENUM (
    'PENDING',
    'RUNNING',
    'SUCCEEDED',
    'FAILED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MetricsSyncTrigger" AS ENUM (
    'MANUAL',
    'TTL_EXPIRED',
    'IDENTITY_CHANGED',
    'INTERNAL_SCHEDULE',
    'SYSTEM'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "IdentityBindingKind" AS ENUM (
    'ORCID',
    'SCOPUS_AUTHOR_ID',
    'OPENALEX_AUTHOR_ID',
    'SEMANTIC_SCHOLAR_AUTHOR_ID'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "IdentityBindingStatus" AS ENUM (
    'ACTIVE',
    'SUPERSEDED',
    'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "SnapshotCaptureReason" AS ENUM (
    'METRIC_CHANGE',
    'MONTHLY',
    'IDENTITY_CHANGE',
    'MANUAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_bibliometric_profiles" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "preferred_display_source" "BibliometricSourceKind",
  "institutional_evaluation_source" "BibliometricSourceKind",
  "last_successful_display_source" "BibliometricSourceKind",
  "last_successful_display_at" TIMESTAMP(3),
  "display_is_stale" BOOLEAN NOT NULL DEFAULT false,
  "sync_status" "BibliometricSyncStatus" NOT NULL DEFAULT 'IDLE',
  "lock_expires_at" TIMESTAMP(3),
  "lock_owner_token" TEXT,
  "last_success_at" TIMESTAMP(3),
  "last_attempt_at" TIMESTAMP(3),
  "last_error" TEXT,
  "identity_epoch" INTEGER NOT NULL DEFAULT 1,
  "active_orcid" TEXT,
  "active_scopus_author_id" TEXT,
  "truncation_status" "TruncationStatus" NOT NULL DEFAULT 'UNKNOWN',
  "extracted_works_count" INTEGER NOT NULL DEFAULT 0,
  "accepted_works_count" INTEGER NOT NULL DEFAULT 0,
  "needs_review_count" INTEGER NOT NULL DEFAULT 0,
  "rejected_works_count" INTEGER NOT NULL DEFAULT 0,
  "known_citations_count" INTEGER NOT NULL DEFAULT 0,
  "unknown_citations_count" INTEGER NOT NULL DEFAULT 0,
  "citation_coverage_percent" DOUBLE PRECISION,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_bibliometric_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_bibliometric_profiles_user_id_key"
  ON "researcher_bibliometric_profiles"("user_id");

CREATE INDEX IF NOT EXISTS "researcher_bibliometric_profiles_sync_status_lock_expires_at_idx"
  ON "researcher_bibliometric_profiles"("sync_status", "lock_expires_at");

DO $$ BEGIN
  ALTER TABLE "researcher_bibliometric_profiles"
    ADD CONSTRAINT "researcher_bibliometric_profiles_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_metric_values" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "source" "BibliometricSourceKind" NOT NULL,
  "metric_key" "MetricKey" NOT NULL,
  "origin" "MetricOriginKind" NOT NULL,
  "value" INTEGER,
  "recorded_at" TIMESTAMP(3) NOT NULL,
  "data_completeness" "MetricCompletenessKind" NOT NULL,
  "calculation_scope" TEXT,
  "is_stale" BOOLEAN NOT NULL DEFAULT false,
  "identity_epoch" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_metric_values_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_metric_values_user_id_source_metric_key_origin_key"
  ON "researcher_metric_values"("user_id", "source", "metric_key", "origin");

CREATE INDEX IF NOT EXISTS "researcher_metric_values_user_id_source_idx"
  ON "researcher_metric_values"("user_id", "source");

CREATE INDEX IF NOT EXISTS "researcher_metric_values_user_id_identity_epoch_idx"
  ON "researcher_metric_values"("user_id", "identity_epoch");

DO $$ BEGIN
  ALTER TABLE "researcher_metric_values"
    ADD CONSTRAINT "researcher_metric_values_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_source_metric_snapshots" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "source" "BibliometricSourceKind" NOT NULL,
  "captured_at" TIMESTAMP(3) NOT NULL,
  "capture_reason" "SnapshotCaptureReason" NOT NULL,
  "publications_count" INTEGER,
  "citations_count" INTEGER,
  "h_index" INTEGER,
  "i10_index" INTEGER,
  "metric_provenance" JSONB NOT NULL,
  "completeness" "MetricCompletenessKind" NOT NULL,
  "truncation_status" "TruncationStatus" NOT NULL DEFAULT 'UNKNOWN',
  "identity_epoch" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "researcher_source_metric_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "researcher_source_metric_snapshots_user_id_source_captured_at_idx"
  ON "researcher_source_metric_snapshots"("user_id", "source", "captured_at");

CREATE INDEX IF NOT EXISTS "researcher_source_metric_snapshots_user_id_captured_at_idx"
  ON "researcher_source_metric_snapshots"("user_id", "captured_at");

DO $$ BEGIN
  ALTER TABLE "researcher_source_metric_snapshots"
    ADD CONSTRAINT "researcher_source_metric_snapshots_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_external_works" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "stable_work_key" TEXT NOT NULL,
  "identity_epoch" INTEGER NOT NULL DEFAULT 1,
  "title" TEXT NOT NULL,
  "normalized_title" TEXT,
  "year" INTEGER,
  "year_unknown" BOOLEAN NOT NULL DEFAULT false,
  "publication_type" TEXT,
  "venue" TEXT,
  "authors" JSONB,
  "doi" TEXT,
  "normalized_doi" TEXT,
  "is_open_access" BOOLEAN,
  "review_status" "ExternalWorkReviewStatus" NOT NULL DEFAULT 'NEEDS_REVIEW',
  "match_confidence" DOUBLE PRECISION,
  "matched_research_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_external_works_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_external_works_user_id_stable_work_key_key"
  ON "researcher_external_works"("user_id", "stable_work_key");

CREATE INDEX IF NOT EXISTS "researcher_external_works_user_id_year_idx"
  ON "researcher_external_works"("user_id", "year");

CREATE INDEX IF NOT EXISTS "researcher_external_works_user_id_normalized_doi_idx"
  ON "researcher_external_works"("user_id", "normalized_doi");

CREATE INDEX IF NOT EXISTS "researcher_external_works_user_id_identity_epoch_idx"
  ON "researcher_external_works"("user_id", "identity_epoch");

CREATE INDEX IF NOT EXISTS "researcher_external_works_user_id_review_status_idx"
  ON "researcher_external_works"("user_id", "review_status");

CREATE INDEX IF NOT EXISTS "researcher_external_works_matched_research_id_idx"
  ON "researcher_external_works"("matched_research_id");

DO $$ BEGIN
  ALTER TABLE "researcher_external_works"
    ADD CONSTRAINT "researcher_external_works_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "researcher_external_works"
    ADD CONSTRAINT "researcher_external_works_matched_research_id_fkey"
    FOREIGN KEY ("matched_research_id") REFERENCES "research"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_external_work_sources" (
  "id" TEXT NOT NULL,
  "work_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "source" "BibliometricSourceKind" NOT NULL,
  "external_work_id" TEXT,
  "citations" INTEGER,
  "url" TEXT,
  "raw_meta" JSONB,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_external_work_sources_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_external_work_sources_work_id_source_key"
  ON "researcher_external_work_sources"("work_id", "source");

CREATE INDEX IF NOT EXISTS "researcher_external_work_sources_user_id_source_idx"
  ON "researcher_external_work_sources"("user_id", "source");

CREATE INDEX IF NOT EXISTS "researcher_external_work_sources_user_id_source_external_work_id_idx"
  ON "researcher_external_work_sources"("user_id", "source", "external_work_id");

DO $$ BEGIN
  ALTER TABLE "researcher_external_work_sources"
    ADD CONSTRAINT "researcher_external_work_sources_work_id_fkey"
    FOREIGN KEY ("work_id") REFERENCES "researcher_external_works"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_work_decisions" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "stable_work_key" TEXT NOT NULL,
  "decision" "WorkDecisionKind" NOT NULL,
  "decided_at" TIMESTAMP(3) NOT NULL,
  "note" TEXT,
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_work_decisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_work_decisions_user_id_stable_work_key_key"
  ON "researcher_work_decisions"("user_id", "stable_work_key");

CREATE INDEX IF NOT EXISTS "researcher_work_decisions_user_id_decision_idx"
  ON "researcher_work_decisions"("user_id", "decision");

CREATE INDEX IF NOT EXISTS "researcher_work_decisions_user_id_revoked_at_idx"
  ON "researcher_work_decisions"("user_id", "revoked_at");

DO $$ BEGIN
  ALTER TABLE "researcher_work_decisions"
    ADD CONSTRAINT "researcher_work_decisions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_identity_bindings" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "kind" "IdentityBindingKind" NOT NULL,
  "value" TEXT NOT NULL,
  "status" "IdentityBindingStatus" NOT NULL DEFAULT 'ACTIVE',
  "checksum_valid" BOOLEAN,
  "identity_epoch" INTEGER NOT NULL,
  "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "valid_to" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_identity_bindings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "researcher_identity_bindings_user_id_kind_status_idx"
  ON "researcher_identity_bindings"("user_id", "kind", "status");

CREATE INDEX IF NOT EXISTS "researcher_identity_bindings_user_id_identity_epoch_idx"
  ON "researcher_identity_bindings"("user_id", "identity_epoch");

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_identity_bindings_user_id_kind_value_identity_epoch_key"
  ON "researcher_identity_bindings"("user_id", "kind", "value", "identity_epoch");

DO $$ BEGIN
  ALTER TABLE "researcher_identity_bindings"
    ADD CONSTRAINT "researcher_identity_bindings_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_metrics_sync_jobs" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "status" "MetricsSyncJobStatus" NOT NULL DEFAULT 'PENDING',
  "trigger" "MetricsSyncTrigger" NOT NULL,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "run_after" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "locked_at" TIMESTAMP(3),
  "lock_owner_token" TEXT,
  "lock_expires_at" TIMESTAMP(3),
  "last_error" TEXT,
  "started_at" TIMESTAMP(3),
  "finished_at" TIMESTAMP(3),
  "payload" JSONB,
  "result" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "researcher_metrics_sync_jobs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "researcher_metrics_sync_jobs_status_run_after_idx"
  ON "researcher_metrics_sync_jobs"("status", "run_after");

CREATE INDEX IF NOT EXISTS "researcher_metrics_sync_jobs_user_id_status_idx"
  ON "researcher_metrics_sync_jobs"("user_id", "status");

CREATE INDEX IF NOT EXISTS "researcher_metrics_sync_jobs_lock_expires_at_idx"
  ON "researcher_metrics_sync_jobs"("lock_expires_at");

DO $$ BEGIN
  ALTER TABLE "researcher_metrics_sync_jobs"
    ADD CONSTRAINT "researcher_metrics_sync_jobs_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "researcher_data_completeness_snapshots" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "captured_at" TIMESTAMP(3) NOT NULL,
  "identity_epoch" INTEGER NOT NULL DEFAULT 1,
  "extracted_works_count" INTEGER NOT NULL,
  "accepted_works_count" INTEGER NOT NULL,
  "needs_review_count" INTEGER NOT NULL,
  "rejected_works_count" INTEGER NOT NULL,
  "known_citations_count" INTEGER NOT NULL,
  "unknown_citations_count" INTEGER NOT NULL,
  "citation_coverage_percent" DOUBLE PRECISION,
  "truncation_status" "TruncationStatus" NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "researcher_data_completeness_snapshots_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "researcher_data_completeness_snapshots_user_id_captured_at_idx"
  ON "researcher_data_completeness_snapshots"("user_id", "captured_at");

DO $$ BEGIN
  ALTER TABLE "researcher_data_completeness_snapshots"
    ADD CONSTRAINT "researcher_data_completeness_snapshots_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
