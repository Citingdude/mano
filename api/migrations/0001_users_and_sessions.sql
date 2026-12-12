-- Users: the two of us. Created with `mano-server add-user`, there is no sign-up.
CREATE TABLE users (
    -- The login name, also used as the person id in the frontend (e.g. 'glenn')
    id            TEXT PRIMARY KEY NOT NULL,
    name          TEXT NOT NULL,
    -- Argon2 hash in PHC format: algorithm, parameters and salt are stored with it
    password_hash TEXT NOT NULL,
    created_at    INTEGER NOT NULL -- unix seconds
) STRICT;

-- Logged-in devices. The cookie holds a random token; we only store its SHA-256 hash,
-- so a leaked database can't be used to log in.
CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY NOT NULL,
    user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL, -- unix seconds
    expires_at INTEGER NOT NULL  -- unix seconds
) STRICT;

CREATE INDEX sessions_user_id ON sessions (user_id);
