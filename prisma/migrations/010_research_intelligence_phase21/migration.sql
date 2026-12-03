-- Phase 2.1 reliability hardening
-- Additive constraints only. Does not modify migrations 008/009 files.
-- Safe on empty or lightly populated intelligence tables.

-- 1) One active job per researcher at DB level
CREATE UNIQUE INDEX IF NOT EXISTS "researcher_metrics_sync_jobs_one_active_per_user"
  ON "researcher_metrics_sync_jobs"("user_id")
  WHERE "status" IN ('PENDING', 'RUNNING');

-- 2) TITLE_YEAR_FP must NOT block two different works sharing title/year.
--    Drop full unique; keep strong-alias uniqueness only.
DROP INDEX IF EXISTS "researcher_work_identity_aliases_user_id_kind_value_key";

CREATE UNIQUE INDEX IF NOT EXISTS "researcher_work_identity_aliases_strong_uidx"
  ON "researcher_work_identity_aliases"("user_id", "kind", "value")
  WHERE "kind" IN (
    'DOI',
    'OPENALEX_WORK',
    'SEMANTIC_SCHOLAR_PAPER',
    'ORCID_PUT_CODE',
    'SCOPUS_EID'
  );

CREATE INDEX IF NOT EXISTS "researcher_work_identity_aliases_user_kind_value_idx"
  ON "researcher_work_identity_aliases"("user_id", "kind", "value");

-- 3) Helpful index for resume/checkpoint scans
CREATE INDEX IF NOT EXISTS "researcher_metrics_sync_jobs_status_user_updated_idx"
  ON "researcher_metrics_sync_jobs"("status", "user_id", "updated_at");
