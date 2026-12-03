-- Phase 2.2 ownership integrity + publication type enrichment columns
-- Does NOT modify migrations 008/009/010.
-- Localhost only until reviewed.

-- 1) Additive columns on external works
ALTER TABLE "researcher_external_works"
  ADD COLUMN IF NOT EXISTS "publication_type_unified" TEXT;

ALTER TABLE "researcher_external_works"
  ADD COLUMN IF NOT EXISTS "correction_of_doi" TEXT;

-- 2) Composite uniqueness enabling composite FKs (id is already PK; this pairs with user_id)
CREATE UNIQUE INDEX IF NOT EXISTS "researcher_external_works_id_user_id_key"
  ON "researcher_external_works"("id", "user_id");

-- 3) Drop simple work_id FKs and replace with composite (user_id, work_id) → (user_id, id)
DO $$ BEGIN
  ALTER TABLE "researcher_work_identity_aliases"
    DROP CONSTRAINT IF EXISTS "researcher_work_identity_aliases_work_id_fkey";
EXCEPTION WHEN undefined_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "researcher_work_decisions"
    DROP CONSTRAINT IF EXISTS "researcher_work_decisions_work_id_fkey";
EXCEPTION WHEN undefined_object THEN NULL;
END $$;

-- Preflight: refuse if any orphan ownership mismatches exist (do not delete)
DO $$
DECLARE
  bad_aliases INT;
  bad_decisions INT;
BEGIN
  SELECT COUNT(*) INTO bad_aliases
  FROM researcher_work_identity_aliases a
  JOIN researcher_external_works w ON w.id = a.work_id
  WHERE a.user_id IS DISTINCT FROM w.user_id;

  SELECT COUNT(*) INTO bad_decisions
  FROM researcher_work_decisions d
  JOIN researcher_external_works w ON w.id = d.work_id
  WHERE d.user_id IS DISTINCT FROM w.user_id;

  IF bad_aliases > 0 OR bad_decisions > 0 THEN
    RAISE EXCEPTION
      'ownership mismatch before Migration 011: aliases=%, decisions=% — resolve manually; no deletes performed',
      bad_aliases, bad_decisions;
  END IF;
END $$;

ALTER TABLE "researcher_work_identity_aliases"
  ADD CONSTRAINT "researcher_work_identity_aliases_work_user_fkey"
  FOREIGN KEY ("work_id", "user_id")
  REFERENCES "researcher_external_works"("id", "user_id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "researcher_work_decisions"
  ADD CONSTRAINT "researcher_work_decisions_work_user_fkey"
  FOREIGN KEY ("work_id", "user_id")
  REFERENCES "researcher_external_works"("id", "user_id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

-- Prisma 1:1 composite relation requires unique on (work_id, user_id)
CREATE UNIQUE INDEX IF NOT EXISTS "researcher_work_decisions_work_id_user_id_key"
  ON "researcher_work_decisions"("work_id", "user_id");

-- 4) Defense-in-depth triggers (also block mismatched INSERT/UPDATE)
CREATE OR REPLACE FUNCTION research_intel_check_alias_user()
RETURNS trigger AS $$
DECLARE
  parent_user TEXT;
BEGIN
  SELECT "user_id" INTO parent_user
  FROM "researcher_external_works"
  WHERE "id" = NEW."work_id";
  IF parent_user IS NULL THEN
    RAISE EXCEPTION 'alias parent work missing';
  END IF;
  IF parent_user IS DISTINCT FROM NEW."user_id" THEN
    RAISE EXCEPTION 'alias user_id must match parent work user_id';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_research_intel_alias_user ON "researcher_work_identity_aliases";
CREATE TRIGGER trg_research_intel_alias_user
  BEFORE INSERT OR UPDATE OF "user_id", "work_id"
  ON "researcher_work_identity_aliases"
  FOR EACH ROW EXECUTE PROCEDURE research_intel_check_alias_user();

CREATE OR REPLACE FUNCTION research_intel_check_decision_user()
RETURNS trigger AS $$
DECLARE
  parent_user TEXT;
BEGIN
  SELECT "user_id" INTO parent_user
  FROM "researcher_external_works"
  WHERE "id" = NEW."work_id";
  IF parent_user IS NULL THEN
    RAISE EXCEPTION 'decision parent work missing';
  END IF;
  IF parent_user IS DISTINCT FROM NEW."user_id" THEN
    RAISE EXCEPTION 'decision user_id must match parent work user_id';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_research_intel_decision_user ON "researcher_work_decisions";
CREATE TRIGGER trg_research_intel_decision_user
  BEFORE INSERT OR UPDATE OF "user_id", "work_id"
  ON "researcher_work_decisions"
  FOR EACH ROW EXECUTE PROCEDURE research_intel_check_decision_user();

-- Prevent changing work.user_id when child rows exist (would break ownership invariants)
CREATE OR REPLACE FUNCTION research_intel_prevent_work_user_reassign()
RETURNS trigger AS $$
BEGIN
  IF NEW."user_id" IS DISTINCT FROM OLD."user_id" THEN
    RAISE EXCEPTION 'researcher_external_works.user_id reassignment is not allowed';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_research_intel_work_user_immutable ON "researcher_external_works";
CREATE TRIGGER trg_research_intel_work_user_immutable
  BEFORE UPDATE OF "user_id"
  ON "researcher_external_works"
  FOR EACH ROW EXECUTE PROCEDURE research_intel_prevent_work_user_reassign();
