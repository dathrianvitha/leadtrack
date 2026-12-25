BEGIN IMMEDIATE;
CREATE TABLE sync_receipts (
 creator INTEGER NOT NULL REFERENCES users(id),
 operation TEXT NOT NULL,
 lead INTEGER NOT NULL UNIQUE REFERENCES leads(id),
 PRIMARY KEY(creator,operation)
);
PRAGMA user_version=5;
COMMIT;
