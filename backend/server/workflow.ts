import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
type Row = Record<string, SQLOutputValue>;
type Send = (status: number, data?: unknown) => void;
export function workflow(
  db: DatabaseSync,
  me: Row,
  team: boolean,
  send: Send,
  b?: Record<string, unknown>,
) {
  const query = (sql: string) => db.prepare(sql);
  if (!b)
    return send(200, {
      rows: query(`SELECT m.*,l.name AS title,a.name AS sender,r.name AS receiver FROM meetings m JOIN leads l ON l.id=m.lead JOIN users a ON a.id=m.requester JOIN users r ON r.id=m.recipient
 WHERE (m.requester=? OR m.recipient=?) AND l.agent=m.requester AND (r.role='owner' OR l.team=r.id) ORDER BY m.id DESC`).all(
        me.id,
        me.id,
      ),
      recipients:
        me.role === "agent"
          ? query(
              "SELECT id,name,role FROM users WHERE active AND (role='owner' OR id=?)",
            ).all(me.manager)
          : [],
      leads: query(
        "SELECT id,name,mobile FROM leads WHERE agent=? ORDER BY name",
      ).all(me.id),
    });
  const id = Number(b.id),
    dest = Number(b.destination),
    when = Number(b.scheduled),
    action = b.action;
  const note = typeof b.note === "string" ? b.note.trim() : "";
  const now = Date.now();
  const fail = (code: number, error: string) => send(code, { error });
  if (team) {
    const u = query("SELECT * FROM users WHERE id=?").get(id);
    if (
      !u ||
      u.role === "owner" ||
      !(me.role === "owner" || (me.role === "do" && u.manager === me.id))
    )
      return send(403);
    const move = action === "move",
      disable = action === "deactivate";
    if (disable) {
      if (!u.active || query("SELECT id FROM users WHERE manager=?").get(id))
        return fail(409, "Move every agent to another DO first.");
    } else {
      if (
        u.role !== "agent" ||
        (move ? me.role !== "owner" : action !== "reassign" || !!u.active)
      )
        return send(403);
      const target = query("SELECT * FROM users WHERE id=? AND active").get(
        dest,
      );
      if (
        !target ||
        (move
          ? target.role !== "do" || dest === u.manager
          : target.role !== "agent" || target.manager !== u.manager)
      )
        return send(403);
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      query(
        "UPDATE meetings SET status='Cancelled',reason='Team change' WHERE (requester=? OR recipient=?) AND status IN ('Pending','Accepted','Rescheduled')",
      ).run(id, id);
      if (disable) {
        query("UPDATE users SET active=0 WHERE id=?").run(id);
        query("DELETE FROM sessions WHERE uid=?").run(id);
      } else {
        query(
          "INSERT INTO events(lead,actor,agent,time,kind,detail) SELECT id,?,agent,?,?,? FROM leads WHERE agent=?",
        ).run(
          me.id,
          now,
          move ? "Team moved" : "Reassigned",
          u.name +
            " → " +
            query("SELECT name FROM users WHERE id=?").get(dest)?.name,
          id,
        );
        if (move) query("UPDATE users SET manager=? WHERE id=?").run(dest, id);
        query(
          "UPDATE leads SET agent=?,team=?,revision=revision+1 WHERE agent=?",
        ).run(move ? id : dest, move ? dest : u.manager, id);
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      if (String(e).includes("leads.team, leads.mobile"))
        return fail(
          409,
          "A mobile number already exists in the destination team. Nothing moved.",
        );
      throw e;
    }
    return send(200);
  }
  if (note.length > 1000) return send(400);
  if (
    (action === "request" || action === "reschedule") &&
    (!Number.isSafeInteger(when) || when <= now || when > 253402280000000)
  )
    return fail(400, "Choose a future time in IST.");
  if (action === "request") {
    if (
      me.role !== "agent" ||
      !query("SELECT id FROM leads WHERE id=? AND agent=?").get(id, me.id) ||
      !query(
        "SELECT id FROM users WHERE id=? AND active AND (role='owner' OR id=?)",
      ).get(dest, me.manager)
    )
      return send(403);
    query(
      "INSERT INTO meetings(lead,requester,recipient,scheduled) VALUES(?,?,?,?)",
    ).run(id, me.id, dest, when);
    return send(200);
  }
  const m = query("SELECT * FROM meetings WHERE id=? AND recipient=?").get(
    id,
    me.id,
  );
  if (!m) return send(403);
  if (action === "complete") {
    if (
      !["Accepted", "Rescheduled"].includes(String(m.status)) ||
      Number(m.scheduled) > now
    )
      return fail(
        409,
        "Complete only a confirmed meeting once its time arrives.",
      );
    if (!note) return fail(400, "Enter an outcome.");
    query(
      "UPDATE meetings SET status='Completed',completed=?,outcome=? WHERE id=?",
    ).run(now, note, id);
  } else {
    if (m.status !== "Pending") return send(409);
    if (action === "accept")
      query("UPDATE meetings SET status='Accepted' WHERE id=?").run(id);
    else if (action === "decline" || action === "reschedule") {
      if (!note) return fail(400, "Enter a reason.");
      if (action === "reschedule" && when === m.scheduled)
        return fail(400, "Choose a different time.");
      query("UPDATE meetings SET status=?,scheduled=?,reason=? WHERE id=?").run(
        action === "decline" ? "Declined" : "Rescheduled",
        action === "decline" ? m.scheduled : when,
        note,
        id,
      );
    } else return send(400);
  }
  return send(200);
}
