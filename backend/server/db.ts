import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";

export function open(memory = false) {
  if (!memory) mkdirSync(".local", { recursive: true });
  const db = new DatabaseSync(memory ? ":memory:" : ".local/leadtrack.db");
  if (!db.prepare("pragma user_version").get()?.user_version)
    db.exec(readFileSync(new URL("./001.sql", import.meta.url), "utf8"));
  if (db.prepare("pragma user_version").get()?.user_version === 1)
    db.exec(readFileSync(new URL("./002.sql", import.meta.url), "utf8"));
  if (db.prepare("pragma user_version").get()?.user_version === 2)
    db.exec(readFileSync(new URL("./003.sql", import.meta.url), "utf8"));
  if (db.prepare("pragma user_version").get()?.user_version === 3)
    db.exec(readFileSync(new URL("./004.sql", import.meta.url), "utf8"));
  if (db.prepare("pragma user_version").get()?.user_version === 4)
    db.exec(readFileSync(new URL("./005.sql", import.meta.url), "utf8"));
  if (db.prepare("pragma user_version").get()?.user_version === 5)
    db.exec(readFileSync(new URL("./006.sql", import.meta.url), "utf8"));
  if (db.prepare("pragma user_version").get()?.user_version === 6)
    db.exec(readFileSync(new URL("./007.sql", import.meta.url), "utf8"));
  return db;
}

export function passwordHash(
  password: string,
  salt = randomBytes(16).toString("hex"),
) {
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}

export function createUser(
  db: DatabaseSync,
  name: string,
  email: string,
  password: string,
  role: string,
  manager: number | null,
) {
  if (
    !name.trim() ||
    name.length > 80 ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 12 ||
    password.length > 128
  )
    throw new Error("Invalid account details");
  return Number(
    db
      .prepare(
        "INSERT INTO users(name,email,hash,role,manager) VALUES(?,?,?,?,?)",
      )
      .run(
        name.trim(),
        email.toLowerCase(),
        passwordHash(password),
        role,
        manager,
      ).lastInsertRowid,
  );
}
