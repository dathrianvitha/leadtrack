BEGIN;
CREATE TABLE targets(
 agent INTEGER NOT NULL REFERENCES users,
 month TEXT NOT NULL,
 leads INTEGER NOT NULL CHECK(leads>=0),
 meetings INTEGER NOT NULL CHECK(meetings>=0),
 policies INTEGER NOT NULL CHECK(policies>=0),
 premium INTEGER NOT NULL CHECK(premium>=0),
 PRIMARY KEY(agent,month)
) STRICT;
CREATE INDEX visit_count ON events(agent,time) WHERE kind='Visit';
CREATE INDEX creation_count ON leads(agent,created);
CREATE INDEX issuance_count ON leads(agent,issued);
PRAGMA user_version=3;
COMMIT;
