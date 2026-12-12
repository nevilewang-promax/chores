ALTER TABLE templates ADD COLUMN background text NOT NULL DEFAULT 'default'
    CHECK (background IN ('default', 'mint', 'sky', 'lavender', 'peach', 'sand'));
ALTER TABLE tasks ADD COLUMN background text NOT NULL DEFAULT 'default'
    CHECK (background IN ('default', 'mint', 'sky', 'lavender', 'peach', 'sand'));
