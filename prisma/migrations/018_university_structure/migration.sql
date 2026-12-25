-- University formation catalog: colleges, centers, departments, and branches.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UniversityEntityKind') THEN
    CREATE TYPE "UniversityEntityKind" AS ENUM ('COLLEGE', 'CENTER', 'OTHER');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UniversityUnitKind') THEN
    CREATE TYPE "UniversityUnitKind" AS ENUM ('DEPARTMENT', 'BRANCH');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "university_entities" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "UniversityEntityKind" NOT NULL,
    "branch_only" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "university_entities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "university_entities_name_key" ON "university_entities"("name");
CREATE INDEX IF NOT EXISTS "university_entities_kind_sort_order_idx" ON "university_entities"("kind", "sort_order");

CREATE TABLE IF NOT EXISTS "university_units" (
    "id" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "UniversityUnitKind" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "university_units_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "university_units_entity_id_name_key" ON "university_units"("entity_id", "name");
CREATE INDEX IF NOT EXISTS "university_units_entity_id_sort_order_idx" ON "university_units"("entity_id", "sort_order");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'university_units_entity_id_fkey'
  ) THEN
    ALTER TABLE "university_units"
      ADD CONSTRAINT "university_units_entity_id_fkey"
      FOREIGN KEY ("entity_id") REFERENCES "university_entities"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
