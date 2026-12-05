-- Notification foundation (Phase 1B)
-- Idempotent / dual-path:
--   A) notifications table already exists (historical db push)
--   B) notifications table missing but users exists
-- Stops with RAISE if incompatible column/constraint definitions are detected.

DO $$
DECLARE
  users_reg regclass := to_regclass('public.users');
  notif_reg regclass := to_regclass('public.notifications');
  col_type text;
  col_udt text;
  col_nullable text;
  fk_def text;
BEGIN
  IF users_reg IS NULL THEN
    RAISE EXCEPTION '014_notification_foundation: public.users is required but missing';
  END IF;

  IF notif_reg IS NULL THEN
    CREATE TABLE "notifications" (
      "id" TEXT NOT NULL,
      "user_id" TEXT NOT NULL,
      "type" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "body" TEXT,
      "link" TEXT,
      "is_read" BOOLEAN NOT NULL DEFAULT false,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
    );
  ELSE
    -- Compatibility checks for existing base columns
    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'id';
    IF col_type IS NULL OR col_udt <> 'text' OR col_nullable <> 'NO' THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.id';
    END IF;

    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'user_id';
    IF col_type IS NULL OR col_udt <> 'text' OR col_nullable <> 'NO' THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.user_id';
    END IF;

    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'type';
    IF col_type IS NULL OR col_udt <> 'text' OR col_nullable <> 'NO' THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.type';
    END IF;

    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'title';
    IF col_type IS NULL OR col_udt <> 'text' OR col_nullable <> 'NO' THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.title';
    END IF;

    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'body';
    IF col_type IS NOT NULL AND (col_udt <> 'text' OR col_nullable <> 'YES') THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.body';
    END IF;

    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'link';
    IF col_type IS NOT NULL AND (col_udt <> 'text' OR col_nullable <> 'YES') THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.link';
    END IF;

    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'is_read';
    IF col_type IS NULL OR col_udt <> 'bool' OR col_nullable <> 'NO' THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.is_read';
    END IF;

    SELECT data_type, udt_name, is_nullable
      INTO col_type, col_udt, col_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'created_at';
    IF col_type IS NULL OR col_udt NOT IN ('timestamp', 'timestamptz') OR col_nullable <> 'NO' THEN
      RAISE EXCEPTION '014_notification_foundation: incompatible notifications.created_at';
    END IF;
  END IF;
END $$;

-- Additive columns for Phase 1B
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "actor_id" TEXT;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "read_at" TIMESTAMP(3);
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "dedupe_key" TEXT;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "source" TEXT;
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "metadata" JSONB;

DO $$
DECLARE
  col_udt text;
  col_nullable text;
BEGIN
  SELECT udt_name, is_nullable INTO col_udt, col_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'actor_id';
  IF col_udt IS NULL OR col_udt <> 'text' OR col_nullable <> 'YES' THEN
    RAISE EXCEPTION '014_notification_foundation: incompatible notifications.actor_id';
  END IF;

  SELECT udt_name, is_nullable INTO col_udt, col_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'read_at';
  IF col_udt IS NULL OR col_udt NOT IN ('timestamp', 'timestamptz') OR col_nullable <> 'YES' THEN
    RAISE EXCEPTION '014_notification_foundation: incompatible notifications.read_at';
  END IF;

  SELECT udt_name, is_nullable INTO col_udt, col_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'dedupe_key';
  IF col_udt IS NULL OR col_udt <> 'text' OR col_nullable <> 'YES' THEN
    RAISE EXCEPTION '014_notification_foundation: incompatible notifications.dedupe_key';
  END IF;

  SELECT udt_name, is_nullable INTO col_udt, col_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'source';
  IF col_udt IS NULL OR col_udt <> 'text' OR col_nullable <> 'YES' THEN
    RAISE EXCEPTION '014_notification_foundation: incompatible notifications.source';
  END IF;

  SELECT udt_name, is_nullable INTO col_udt, col_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'metadata';
  IF col_udt IS NULL OR col_udt <> 'jsonb' OR col_nullable <> 'YES' THEN
    RAISE EXCEPTION '014_notification_foundation: incompatible notifications.metadata (expected jsonb)';
  END IF;
END $$;

-- Primary key (case B may already have it from CREATE TABLE)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.notifications'::regclass AND contype = 'p'
  ) THEN
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");
  END IF;
END $$;

-- Recipient FK: Cascade
DO $$
DECLARE
  fk_def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO fk_def
  FROM pg_constraint
  WHERE conname = 'notifications_user_id_fkey'
    AND conrelid = 'public.notifications'::regclass;

  IF fk_def IS NULL THEN
    ALTER TABLE "notifications"
      ADD CONSTRAINT "notifications_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  ELSE
    IF position('REFERENCES users(id)' in lower(replace(fk_def, '"', ''))) = 0
       AND position('references users(id)' in lower(replace(fk_def, '"', ''))) = 0
       AND position('REFERENCES "users"("id")' in fk_def) = 0 THEN
      RAISE EXCEPTION '014_notification_foundation: unexpected notifications_user_id_fkey definition: %', fk_def;
    END IF;
    IF position('ON DELETE CASCADE' in upper(fk_def)) = 0 THEN
      RAISE EXCEPTION '014_notification_foundation: notifications_user_id_fkey must use ON DELETE CASCADE: %', fk_def;
    END IF;
  END IF;
END $$;

-- Actor FK: Set Null
DO $$
DECLARE
  fk_def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO fk_def
  FROM pg_constraint
  WHERE conname = 'notifications_actor_id_fkey'
    AND conrelid = 'public.notifications'::regclass;

  IF fk_def IS NULL THEN
    ALTER TABLE "notifications"
      ADD CONSTRAINT "notifications_actor_id_fkey"
      FOREIGN KEY ("actor_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  ELSE
    IF position('ON DELETE SET NULL' in upper(fk_def)) = 0 THEN
      RAISE EXCEPTION '014_notification_foundation: notifications_actor_id_fkey must use ON DELETE SET NULL: %', fk_def;
    END IF;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "notifications_dedupe_key_key"
  ON "notifications"("dedupe_key");

CREATE INDEX IF NOT EXISTS "notifications_user_id_created_at_id_idx"
  ON "notifications"("user_id", "created_at", "id");

CREATE INDEX IF NOT EXISTS "notifications_user_id_is_read_created_at_id_idx"
  ON "notifications"("user_id", "is_read", "created_at", "id");
