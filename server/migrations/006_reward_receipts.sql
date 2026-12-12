ALTER TABLE ledger ADD COLUMN reward_seen_at timestamptz;

UPDATE ledger SET reward_seen_at = now() WHERE kind IN ('task', 'creator');

CREATE INDEX ledger_pending_rewards ON ledger (household_id, user_id, recorded_at)
    WHERE kind IN ('task', 'creator') AND reward_seen_at IS NULL;
