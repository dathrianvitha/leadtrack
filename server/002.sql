BEGIN;
CREATE TABLE stages(
 name TEXT PRIMARY KEY,
 position INTEGER UNIQUE NOT NULL
);
INSERT INTO stages VALUES ('New',1),('Contacted',2),('Met',3),('Canvassing',4),
 ('DO Meeting',5),('Proposal Submitted',6),('Policy Issued',7),('Lost',8);

CREATE TABLE leads(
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
 CHECK((stage='Policy Issued')=(actual IS NOT NULL)),
 CHECK((stage='Policy Issued')=(issued IS NOT NULL))
);
CREATE INDEX assigned ON leads(agent);
CREATE TABLE events(
 id INTEGER PRIMARY KEY,
 lead INTEGER NOT NULL REFERENCES leads,
 actor INTEGER NOT NULL REFERENCES users,
 agent INTEGER NOT NULL REFERENCES users,
 time INTEGER NOT NULL,
 kind TEXT NOT NULL,
 detail TEXT NOT NULL,
 previous TEXT,
 destination TEXT,
 amount INTEGER
);
CREATE INDEX timeline ON events(lead,id);
PRAGMA user_version=2;
COMMIT;
