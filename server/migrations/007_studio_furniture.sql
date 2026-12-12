ALTER TABLE catalog_items
    ADD COLUMN width double precision CHECK (width > 0),
    ADD COLUMN depth double precision CHECK (depth > 0);

UPDATE catalog_items AS c SET width = d.width, depth = d.depth
FROM (VALUES
    ('welcome-mat', 0.90, 0.55), ('rug', 2.00, 1.40),
    ('wall-print', 0.72, 0.08), ('small-plant', 0.45, 0.45),
    ('table-lamp', 0.35, 0.35), ('books', 0.32, 0.24)
) AS d(id, width, depth)
WHERE c.id = d.id;

ALTER TABLE catalog_items
    ALTER COLUMN width SET NOT NULL,
    ALTER COLUMN depth SET NOT NULL;

INSERT INTO catalog_items (id, title, slot, price, width, depth) VALUES
    ('sofa', '沙发', 'sofa', 160, 2.00, 0.90),
    ('bed', '双人床', 'bed', 200, 1.60, 2.10),
    ('dining-table', '餐桌', 'dining-table', 100, 1.35, 0.80),
    ('chair', '餐椅', 'chair', 40, 0.50, 0.50),
    ('floor-lamp', '落地灯', 'floor-lamp', 75, 0.46, 0.46),
    ('cabinet', '矮柜', 'cabinet', 90, 1.20, 0.42);

-- Each purchase represents one movable instance, even when two members own the same item.
ALTER TABLE placements
    DROP CONSTRAINT placements_pkey,
    ADD PRIMARY KEY (household_id, user_id, item_id),
    ADD COLUMN x double precision,
    ADD COLUMN z double precision,
    ADD COLUMN rotation smallint NOT NULL DEFAULT 0 CHECK (rotation IN (0,90,180,270)),
    ADD COLUMN placed_at timestamptz NOT NULL DEFAULT clock_timestamp();

-- The old primary key allowed at most one instance per slot.
UPDATE placements AS p SET x = pos.x, z = pos.z, rotation = pos.rotation
FROM (VALUES
    ('floor', 0.50, 0.20, 0),
    ('wall', 3.46, 0.15, 270),
    ('plant', 2.98, -1.96, 0),
    ('lamp', -0.75, -1.80, 0),
    ('shelf', 1.50, 1.80, 0)
) AS pos(slot, x, z, rotation)
WHERE p.slot = pos.slot;

ALTER TABLE placements
    ALTER COLUMN x SET NOT NULL,
    ALTER COLUMN z SET NOT NULL;
