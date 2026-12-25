PRAGMA foreign_keys=OFF;
BEGIN IMMEDIATE;
ALTER TABLE stages ADD COLUMN label TEXT NOT NULL DEFAULT '';
ALTER TABLE stages ADD COLUMN category TEXT NOT NULL DEFAULT 'open' CHECK(category IN ('open','won','lost'));
ALTER TABLE stages ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1));
UPDATE stages SET label=name,category=CASE name WHEN 'Policy Issued' THEN 'won' WHEN 'Lost' THEN 'lost' ELSE 'open' END;
CREATE UNIQUE INDEX stage_labels ON stages(lower(label));
CREATE TABLE leads_next(
 id INTEGER PRIMARY KEY,
 team INTEGER NOT NULL REFERENCES users,
 agent INTEGER NOT NULL REFERENCES users,
 creator INTEGER NOT NULL REFERENCES users,
 created INTEGER NOT NULL,
 name TEXT NOT NULL,
 mobile TEXT NOT NULL,
 area TEXT NOT NULL,
 occupation TEXT NOT NULL,
 source INTEGER REFERENCES catalog,
 product INTEGER REFERENCES catalog,
 expected INTEGER,
 followup TEXT NOT NULL,
 stage TEXT NOT NULL REFERENCES stages,
 actual INTEGER,
 issued INTEGER,
 revision INTEGER NOT NULL DEFAULT 1,
 UNIQUE(team,mobile),
 CHECK((actual IS NULL)=(issued IS NULL))
);
INSERT INTO leads_next SELECT * FROM leads;
DROP TABLE leads;
ALTER TABLE leads_next RENAME TO leads;
CREATE INDEX assigned ON leads(agent);
CREATE INDEX creation_count ON leads(agent,created);
CREATE INDEX issuance_count ON leads(agent,issued);
PRAGMA user_version=6;
COMMIT;
PRAGMA foreign_keys=ON;
