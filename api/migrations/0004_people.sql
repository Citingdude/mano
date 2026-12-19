-- People: who a plan is for (Glenn, Lieselotte, later the children). Apart from users,
-- who can log in: a child is a person without a login, and a login needn't be a person.

CREATE TABLE people (
    id         TEXT PRIMARY KEY NOT NULL, -- e.g. 'glenn'; events store it
    name       TEXT NOT NULL,
    color      TEXT NOT NULL,             -- #rrggbb, for their plans and avatar
    sort_order INTEGER NOT NULL,          -- the order the app shows them in
    created_at INTEGER NOT NULL           -- unix seconds
) STRICT;

-- Until now every user was also a person, with the same id: keep them, so existing
-- events need no change. The colours are the ones the app had built in.
INSERT INTO people (id, name, color, sort_order, created_at)
SELECT id,
       name,
       CASE id WHEN 'glenn' THEN '#3b82f6' WHEN 'lieselotte' THEN '#ec4899' ELSE '#64748b' END,
       row_number() OVER (ORDER BY created_at, id),
       created_at
FROM users;

-- Which person a login is, if any (e.g. to suggest them for a new plan)
ALTER TABLE users ADD COLUMN person_id TEXT REFERENCES people (id) ON DELETE SET NULL;
UPDATE users SET person_id = id;

-- events.person_id pointed at users; now at people. SQLite can't change a foreign key in
-- place, so the table is rebuilt: same columns and rows, new reference.
CREATE TABLE events_new (
    id         TEXT PRIMARY KEY NOT NULL,
    date       TEXT NOT NULL,
    title      TEXT NOT NULL,
    time       TEXT,             -- HH:MM; NULL means no set time
    person_id  TEXT REFERENCES people (id) ON DELETE SET NULL, -- NULL means a shared plan
    created_at INTEGER NOT NULL,
    created_by TEXT REFERENCES users (id) ON DELETE SET NULL,
    updated_at INTEGER NOT NULL,
    updated_by TEXT REFERENCES users (id) ON DELETE SET NULL
) STRICT;

INSERT INTO events_new (id, date, title, time, person_id, created_at, created_by, updated_at, updated_by)
SELECT id, date, title, time, person_id, created_at, created_by, updated_at, updated_by
FROM events;

DROP TABLE events;
ALTER TABLE events_new RENAME TO events;
CREATE INDEX events_date ON events (date);
