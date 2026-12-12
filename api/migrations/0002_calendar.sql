-- Dates are TEXT in YYYY-MM-DD form: they sort chronologically as plain text.
-- updated_by / created_by remember who changed what, for later (e.g. "changed by Glenn").

-- One shift per day. Shift types are defined in the frontend; this stores their id.
CREATE TABLE shifts (
    date          TEXT PRIMARY KEY NOT NULL,
    shift_type_id TEXT NOT NULL,
    updated_at    INTEGER NOT NULL, -- unix seconds
    updated_by    TEXT REFERENCES users (id) ON DELETE SET NULL
) STRICT;

-- Plans. The id comes from the app, so it can create events (and undo removals) before
-- the server has answered.
CREATE TABLE events (
    id         TEXT PRIMARY KEY NOT NULL,
    date       TEXT NOT NULL,
    title      TEXT NOT NULL,
    time       TEXT,             -- HH:MM; NULL means no set time
    person_id  TEXT REFERENCES users (id) ON DELETE SET NULL, -- NULL means a shared plan
    created_at INTEGER NOT NULL,
    created_by TEXT REFERENCES users (id) ON DELETE SET NULL,
    updated_at INTEGER NOT NULL,
    updated_by TEXT REFERENCES users (id) ON DELETE SET NULL
) STRICT;

CREATE INDEX events_date ON events (date);
