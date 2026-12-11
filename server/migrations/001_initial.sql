CREATE TABLE profiles (id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE households (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
CREATE TABLE household_members (
    household_id uuid NOT NULL REFERENCES households(id), user_id uuid NOT NULL UNIQUE REFERENCES profiles(id),
    PRIMARY KEY (household_id, user_id)
);
CREATE TABLE invitations (
    code_hash bytea PRIMARY KEY, household_id uuid NOT NULL REFERENCES households(id),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days', used_at timestamptz
);
CREATE TABLE rooms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), household_id uuid NOT NULL REFERENCES households(id),
    name text NOT NULL, UNIQUE (household_id, id)
);
CREATE TABLE templates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), household_id uuid NOT NULL REFERENCES households(id),
    room_id uuid NOT NULL, title text NOT NULL, estimate integer NOT NULL CHECK (estimate BETWEEN 1 AND 1440),
    FOREIGN KEY (household_id, room_id) REFERENCES rooms(household_id, id) ON DELETE CASCADE
);
CREATE TABLE tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), household_id uuid NOT NULL REFERENCES households(id),
    template_id uuid REFERENCES templates(id) ON DELETE SET NULL, title text NOT NULL,
    estimate integer NOT NULL CHECK (estimate BETWEEN 1 AND 1440), due_date date NOT NULL,
    status text NOT NULL DEFAULT 'open', creator_id uuid NOT NULL, assignee_id uuid,
    minutes integer CHECK (minutes BETWEEN 1 AND 1440), completed_at timestamptz,
    CHECK (
        (status = 'open' AND assignee_id IS NULL AND minutes IS NULL AND completed_at IS NULL)
        OR (status = 'claimed' AND assignee_id IS NOT NULL AND minutes IS NULL AND completed_at IS NULL)
        OR (status = 'completed' AND assignee_id IS NOT NULL AND minutes IS NOT NULL AND completed_at IS NOT NULL)
    ),
    FOREIGN KEY (household_id, creator_id) REFERENCES household_members(household_id, user_id),
    FOREIGN KEY (household_id, assignee_id) REFERENCES household_members(household_id, user_id)
);
CREATE INDEX tasks_household_due_idx ON tasks(household_id, due_date, id);

CREATE TABLE catalog_items (
    id text PRIMARY KEY, title text NOT NULL, slot text NOT NULL,
    price integer NOT NULL CHECK (price > 0), UNIQUE (slot, id)
);
INSERT INTO catalog_items (id, title, slot, price) VALUES
    ('welcome-mat', '迎宾地垫', 'floor', 30), ('rug', '柔软地毯', 'floor', 120),
    ('wall-print', '墙面挂画', 'wall', 55), ('small-plant', '小盆栽', 'plant', 45),
    ('table-lamp', '桌灯', 'lamp', 80), ('books', '一叠书', 'shelf', 65);

CREATE TABLE purchases (
    household_id uuid NOT NULL, user_id uuid NOT NULL, item_id text NOT NULL REFERENCES catalog_items(id),
    PRIMARY KEY (household_id, user_id, item_id),
    FOREIGN KEY (household_id, user_id) REFERENCES household_members(household_id, user_id)
);
CREATE TABLE placements (
    household_id uuid NOT NULL, user_id uuid NOT NULL, slot text NOT NULL, item_id text NOT NULL,
    PRIMARY KEY (household_id, slot),
    FOREIGN KEY (household_id, user_id, item_id) REFERENCES purchases(household_id, user_id, item_id),
    FOREIGN KEY (slot, item_id) REFERENCES catalog_items(slot, id)
);
CREATE TABLE ledger (
    household_id uuid NOT NULL, user_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('task', 'creator', 'coupon', 'purchase')), reference text NOT NULL,
    delta integer NOT NULL CHECK ((kind = 'purchase' AND delta < 0) OR (kind IN ('task', 'creator', 'coupon') AND delta > 0)),
    recorded_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (household_id, user_id, kind, reference),
    FOREIGN KEY (household_id, user_id) REFERENCES household_members(household_id, user_id)
);
CREATE TABLE request_keys (
    user_id uuid NOT NULL REFERENCES profiles(id), request_key text NOT NULL,
    fingerprint bytea NOT NULL, response jsonb NOT NULL,
    PRIMARY KEY (user_id, request_key)
);

-- The Go service accesses these tables directly using the migration owner's connection.
-- Supabase browser roles use Auth only.
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE households ENABLE ROW LEVEL SECURITY;
ALTER TABLE household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE placements ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_keys ENABLE ROW LEVEL SECURITY;
