-- Plans that last several days and plans that come back. A repeating plan is one row; the
-- app works out which days it falls on.
ALTER TABLE events ADD COLUMN end_date TEXT;      -- last day, included; NULL means one day
ALTER TABLE events ADD COLUMN repeat TEXT;        -- weekly, biweekly, monthly, yearly; NULL: once
ALTER TABLE events ADD COLUMN repeat_until TEXT;  -- no new ones start after this day; NULL: no end
ALTER TABLE events ADD COLUMN skipped_dates TEXT; -- JSON array: start days left out; NULL: none
