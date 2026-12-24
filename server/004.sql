BEGIN;
ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
CREATE TABLE meetings(
 id INTEGER PRIMARY KEY, lead INTEGER NOT NULL REFERENCES leads,
 requester INTEGER NOT NULL REFERENCES users, recipient INTEGER NOT NULL REFERENCES users,
 scheduled bigint NOT NULL, status TEXT NOT NULL DEFAULT 'Pending'
 CHECK(status IN ('Pending','Accepted','Rescheduled','Declined','Completed','Cancelled')),
 reason TEXT, outcome TEXT, completed bigint,
 CHECK((status='Completed')=(completed IS NOT NULL))
);
CREATE INDEX inbox ON meetings(recipient);
CREATE INDEX credits ON meetings(requester,completed);
PRAGMA user_version=4;
COMMIT;
