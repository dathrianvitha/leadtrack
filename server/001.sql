BEGIN;
CREATE TABLE users (
 id INTEGER PRIMARY KEY,
 name TEXT NOT NULL,
 email TEXT UNIQUE NOT NULL COLLATE NOCASE,
 hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('owner','do','agent')),
 manager INTEGER REFERENCES users,
 CHECK((role='agent')=(manager IS NOT NULL))
);
CREATE UNIQUE INDEX one_owner ON users(role) WHERE role='owner';
CREATE TABLE sessions (
 token TEXT PRIMARY KEY,
 uid INTEGER NOT NULL REFERENCES users,
 expires INTEGER NOT NULL
);
CREATE TABLE catalog (
 id INTEGER PRIMARY KEY,
 kind TEXT NOT NULL CHECK(kind IN ('Product','Source')),
 name TEXT NOT NULL COLLATE NOCASE,
 archived INTEGER NOT NULL DEFAULT 0,
 UNIQUE(kind,name)
);
PRAGMA user_version=1;
COMMIT;
