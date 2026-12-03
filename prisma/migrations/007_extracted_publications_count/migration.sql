-- Cache count of extracted (non-local) publications for sidebar / KPI
ALTER TABLE "researcher_links"
ADD COLUMN IF NOT EXISTS "extracted_count" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "researcher_links"
ADD COLUMN IF NOT EXISTS "extracted_counted_at" TIMESTAMP(3);
