ALTER TABLE templates ADD COLUMN recurrence_weekdays integer[] NOT NULL DEFAULT '{}';

UPDATE templates SET recurrence_weekdays = ARRAY[recurrence_weekday]
WHERE recurrence = 'weekly';

ALTER TABLE templates
    DROP CONSTRAINT templates_recurrence_check,
    DROP COLUMN recurrence_weekday,
    ADD CONSTRAINT templates_recurrence_check CHECK (
        (recurrence = 'none' AND recurrence_weekdays = '{}' AND recurrence_timezone IS NULL AND recurrence_creator_id IS NULL)
        OR (recurrence = 'daily' AND recurrence_weekdays = '{}' AND recurrence_timezone IS NOT NULL AND recurrence_creator_id IS NOT NULL)
        OR (recurrence = 'weekly' AND cardinality(recurrence_weekdays) BETWEEN 1 AND 7
            AND recurrence_weekdays <@ ARRAY[1, 2, 3, 4, 5, 6, 7]
            AND recurrence_timezone IS NOT NULL AND recurrence_creator_id IS NOT NULL)
    );
