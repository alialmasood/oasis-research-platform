-- Formation dean / center-director accounts.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "entity_account_kind" TEXT;

CREATE INDEX IF NOT EXISTS "users_entity_account_kind_entity_idx"
  ON "users" ("entity_account_kind", "entity");

INSERT INTO "roles" ("id", "name", "description", "created_at", "updated_at")
SELECT 'role_entity_manager', 'ENTITY_MANAGER', 'عميد كلية أو مدير مركز', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "name" = 'ENTITY_MANAGER');
