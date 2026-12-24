import { open, createUser } from "./db.ts";
const db = open();
const seed = process.argv.includes("--seed");
const pass =
  (seed ? process.env.DEMO_PASSWORD : process.env.OWNER_PASSWORD) || "";
db.exec("BEGIN IMMEDIATE");
try {
  if (db.prepare("select id from users limit 1").get())
    throw Error("Already initialized");
  createUser(
    db,
    "Workspace owner",
    seed ? "owner@example.test" : process.env.OWNER_EMAIL || "",
    pass,
    "owner",
    null,
  );
  if (seed) {
    for (const team of ["A", "B"]) {
      const manager = createUser(
        db,
        "DO-" + team,
        "do-" + team + "@example.test",
        pass,
        "do",
        null,
      );
      for (const id of team === "A" ? ["A1", "A2"] : ["B1"])
        createUser(db, id, id + "@example.test", pass, "agent", manager);
    }
    db.exec(
      "INSERT INTO catalog(kind,name) VALUES ('Product','Demo plan'),('Source','Referral')",
    );
  }
  db.exec("COMMIT");
  console.log("Initialized local workspace");
} catch {
  db.exec("ROLLBACK");
  console.error(
    "Setup refused. Check for an existing workspace, valid email and a 12–128 character password.",
  );
  process.exitCode = 1;
}
db.close();
