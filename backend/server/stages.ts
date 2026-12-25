import type { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
export function stages(
  db: DatabaseSync,
  role: unknown,
  send: (s: number, b?: unknown) => void,
  b?: Record<string, unknown>,
) {
  if (role !== "owner") return send(403);
  const list = () => db.prepare("SELECT * FROM stages ORDER BY position").all();
  if (!b) return send(200, list());
  const key = String(b.key),
    label = String(b.label ?? "").trim(),
    category = String(b.category);
  const reject = (error: string) => {
    db.exec("ROLLBACK");
    return send(409, { error });
  };
  db.exec("BEGIN IMMEDIATE");
  try {
    const rows = list(),
      index = rows.findIndex((r) => r.name === key),
      row = rows[index];
    if (!row && b.action !== "add") return reject("Refresh stages.");
    if (b.action === "up" || b.action === "down") {
      const other = rows[index + (b.action === "up" ? -1 : 1)];
      if (!other) return reject("Already at the boundary.");
      const move = db.prepare("UPDATE stages SET position=? WHERE name=?");
      move.run(0, key);
      move.run(row.position, other.name);
      move.run(other.position, key);
    } else {
      if (
        b.action === "delete" ||
        (b.action === "save" && category !== row.category)
      ) {
        if (
          db
            .prepare(
              "SELECT 1 FROM leads WHERE stage=? UNION ALL SELECT 1 FROM events WHERE destination=? OR previous=? LIMIT 1",
            )
            .get(key, key, key)
        )
          return reject("Stage in use. Rename or deactivate it instead.");
      }
      if (b.action === "delete")
        db.prepare("DELETE FROM stages WHERE name=?").run(key);
      else {
        if (
          !label ||
          label.length > 50 ||
          !["open", "won", "lost"].includes(category)
        )
          return reject("Check label and category.");
        if (b.action === "add")
          db.prepare(
            "INSERT INTO stages(name,position,label,category) SELECT ?,max(position)+1,?,? FROM stages",
          ).run(randomUUID(), label, category);
        else if (b.action === "save")
          db.prepare(
            "UPDATE stages SET label=?,category=?,enabled=? WHERE name=?",
          ).run(label, category, b.enabled ? 1 : 0, key);
        else return reject("Unknown action.");
      }
    }
    if (list().find((r) => r.enabled)?.category !== "open")
      return reject("Keep an open stage first.");
    db.exec("COMMIT");
  } catch {
    return reject("Check for duplicate stage names.");
  }
  send(200, list());
}
