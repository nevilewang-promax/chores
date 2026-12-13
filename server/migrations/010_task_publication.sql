-- Existing tasks have no publication timestamp. Start their age at migration.
ALTER TABLE tasks ADD COLUMN published_at timestamptz NOT NULL DEFAULT now();
