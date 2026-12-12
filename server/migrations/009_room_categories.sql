ALTER TABLE rooms ADD COLUMN categories text[] NOT NULL DEFAULT '{}';
UPDATE rooms SET categories = ARRAY[name] WHERE name IN ('厨房','客厅','卫生间');
