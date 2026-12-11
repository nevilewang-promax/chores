ALTER TABLE templates
    ADD COLUMN description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
    ADD COLUMN icon text NOT NULL DEFAULT 'spark' CHECK (icon ~ '^[a-z][a-z0-9-]{0,31}$');

ALTER TABLE tasks
    ADD COLUMN description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
    ADD COLUMN icon text NOT NULL DEFAULT 'spark' CHECK (icon ~ '^[a-z][a-z0-9-]{0,31}$'),
    ADD COLUMN room_id uuid,
    ADD CONSTRAINT tasks_household_room_fkey
        FOREIGN KEY (household_id, room_id) REFERENCES rooms(household_id, id) ON DELETE SET NULL (room_id);

UPDATE tasks
SET room_id = templates.room_id
FROM templates
WHERE tasks.template_id = templates.id
  AND tasks.household_id = templates.household_id;
