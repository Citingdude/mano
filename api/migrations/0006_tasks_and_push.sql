-- Tasks: things to do, for one person or both, optionally with a day and a reminder.
CREATE TABLE tasks (
    id          TEXT PRIMARY KEY NOT NULL, -- made by the app, like an event's
    title       TEXT NOT NULL,
    date        TEXT,    -- YYYY-MM-DD, the day to do it by; NULL means no day
    person_id   TEXT REFERENCES people (id) ON DELETE SET NULL, -- NULL means a shared task
    remind_at   INTEGER, -- unix seconds; NULL means no reminder
    -- When the reminder at remind_at was dealt with (sent, or not needed any more)
    reminded_at INTEGER,
    done_at     INTEGER, -- unix seconds; NULL means still to do
    created_at  INTEGER NOT NULL,
    created_by  TEXT REFERENCES users (id) ON DELETE SET NULL,
    updated_at  INTEGER NOT NULL,
    updated_by  TEXT REFERENCES users (id) ON DELETE SET NULL
) STRICT;

-- The reminders still to send, looked through every few seconds
CREATE INDEX tasks_to_remind ON tasks (remind_at)
    WHERE remind_at IS NOT NULL AND reminded_at IS NULL;

-- Devices that get notifications. One per login session, and gone with it: a device that is
-- logged out (also from elsewhere, by a password change) gets no more notifications.
CREATE TABLE push_subscriptions (
    session_hash TEXT PRIMARY KEY NOT NULL REFERENCES sessions (token_hash) ON DELETE CASCADE,
    endpoint     TEXT NOT NULL UNIQUE, -- where the browser's push service takes messages
    p256dh       TEXT NOT NULL,        -- the device's keys, to encrypt messages with
    auth         TEXT NOT NULL,
    created_at   INTEGER NOT NULL
) STRICT;

-- The key pair that identifies this server to push services (VAPID). Made on first use; at
-- most one row. Devices subscribe to this public key, so it has to stay the same.
CREATE TABLE push_keys (
    id          INTEGER PRIMARY KEY CHECK (id = 1),
    public_key  TEXT NOT NULL,
    private_key TEXT NOT NULL
) STRICT;
