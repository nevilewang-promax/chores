ALTER TABLE templates
    ADD COLUMN recurrence text NOT NULL DEFAULT 'none',
    ADD COLUMN recurrence_weekday integer,
    ADD COLUMN recurrence_timezone text,
    ADD COLUMN recurrence_creator_id uuid,
    ADD CONSTRAINT templates_recurrence_check CHECK (
        (recurrence = 'none' AND recurrence_weekday IS NULL AND recurrence_timezone IS NULL AND recurrence_creator_id IS NULL)
        OR (recurrence = 'daily' AND recurrence_weekday IS NULL AND recurrence_timezone IS NOT NULL AND recurrence_creator_id IS NOT NULL)
        OR (recurrence = 'weekly' AND recurrence_weekday IS NOT NULL AND recurrence_weekday BETWEEN 1 AND 7
            AND recurrence_timezone IS NOT NULL AND recurrence_creator_id IS NOT NULL)
    ),
    ADD FOREIGN KEY (household_id, recurrence_creator_id) REFERENCES household_members(household_id, user_id);

ALTER TABLE tasks ADD COLUMN automatically_published boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX tasks_automatic_template_date_idx ON tasks(template_id, due_date)
    WHERE automatically_published;
