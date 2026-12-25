import type { DatabaseSync, SQLOutputValue } from "node:sqlite";

type Row = Record<string, SQLOutputValue>;
type Send = (status: number, data?: unknown) => void;

const query =
  "SELECT l.*,u.name AS assigned FROM leads l JOIN users u ON u.id=l.agent WHERE ";
function scope(me: Row) {
  return me.role === "owner"
    ? "1"
    : me.role === "do"
      ? "l.team=" + Number(me.id)
      : "l.agent=" + Number(me.id);
}

export function leads(
  db: DatabaseSync,
  me: Row,
  id: number | null,
  send: Send,
  body?: Record<string, unknown>,
  operation?: string,
) {
  const scoped = query + scope(me);
  if (!body && id === null)
    return send(200, {
      rows: db.prepare(scoped + " ORDER BY l.id DESC").all(),
      config: db.prepare("SELECT * FROM stages ORDER BY position").all(),
      stages: db
        .prepare("SELECT name FROM stages WHERE enabled=1 ORDER BY position")
        .all()
        .map((s) => s.name),
      catalog: db.prepare("SELECT * FROM catalog ORDER BY name").all(),
    });
  const old =
    id === null ? undefined : db.prepare(scoped + " AND l.id=?").get(id);
  if (id !== null && !old) return send(404);
  if (!body)
    return send(200, {
      lead: old,
      history: db
        .prepare(
          "SELECT e.*,u.name AS author FROM events e JOIN users u ON u.id=e.actor WHERE e.lead=? ORDER BY e.id DESC",
        )
        .all(id),
    });
  if (me.role === "do") return send(403);
  if (operation) {
    const receipt = db
      .prepare("SELECT lead FROM sync_receipts WHERE creator=? AND operation=?")
      .get(me.id, operation);
    if (receipt) return send(201, { id: receipt.lead });
  }
  const agent =
    old?.agent ?? (me.role === "agent" ? me.id : Number(body.agent));
  const team = db
    .prepare("SELECT manager FROM users WHERE active AND id=? AND role='agent'")
    .get(agent)?.manager;
  const fail = (error: string) => send(400, { error });
  if (!team) return fail("Choose an agent.");
  if (old && old.revision !== body.revision)
    return send(409, {
      error: "This lead changed. Return to the list and reopen it.",
    });
  const field = (key: string) =>
    typeof body[key] === "string" ? body[key].trim() : "";
  const name = field("name"),
    mobile = field("mobile").replace(/[ -]/g, "").replace(/^\+91/, "");
  if (!name || name.length > 80)
    return fail("Name must contain 1–80 characters.");
  if (!/^\d{10}$/.test(mobile))
    return fail("Mobile must have 10 digits with optional +91.");
  const stage = old
    ? field("stage")
    : String(
        db
          .prepare(
            "SELECT name FROM stages WHERE enabled=1 ORDER BY position LIMIT 1",
          )
          .get()?.name,
      );
  const config = db.prepare("SELECT * FROM stages WHERE name=?").get(stage);
  const won = config?.category === "won";
  if (!config || (!config.enabled && stage !== old?.stage))
    return fail("Select a valid stage.");
  const followup = field("followup");
  if (
    followup &&
    (!/^\d{4}-\d\d-\d\d$/.test(followup) ||
      !Number.isFinite(Date.parse(followup)) ||
      new Date(followup).toISOString().slice(0, 10) !== followup)
  )
    return fail("Enter a valid follow-up date.");
  const money = (value: string) =>
    /^\d{1,12}(\.\d{1,2})?$/.test(value)
      ? Math.round(Number(value) * 100)
      : null;
  const expected = money(field("expected")),
    actual = won ? money(field("actual")) : null;
  if (expected === null && field("expected"))
    return fail("Check expected annual premium.");
  if (won && actual === null)
    return fail("Enter actual annual premium with up to two decimal places.");
  const product = Number(body.product || 0),
    source = Number(body.source || 0);
  for (const [key, value] of [
    ["product", product],
    ["source", source],
  ] as const) {
    if (
      value !== 0 &&
      value !== old?.[key] &&
      !db
        .prepare(
          "SELECT id FROM catalog WHERE id=? AND lower(kind)=? AND archived=0",
        )
        .get(value, key)
    )
      return fail("Choose a valid " + key + ".");
  }
  const now = Date.now();
  const issued = won ? (old?.issued ?? now) : null;
  const values = [
    name,
    mobile,
    field("area"),
    field("occupation"),
    source || null,
    product || null,
    expected,
    followup,
    stage,
    actual,
    issued,
  ];
  db.exec("BEGIN IMMEDIATE");
  try {
    if (old) {
      const result = db
        .prepare(
          "UPDATE leads SET name=?,mobile=?,area=?,occupation=?,source=?,product=?,expected=?,followup=?,stage=?,actual=?,issued=?,revision=revision+1 WHERE id=? AND revision=?",
        )
        .run(...values, id, old.revision);
      if (!result.changes) {
        db.exec("ROLLBACK");
        return send(409, { error: "Reopen this lead before saving." });
      }
    } else {
      id = Number(
        db
          .prepare(
            "INSERT INTO leads(team,agent,creator,created,name,mobile,area,occupation,source,product,expected,followup,stage,actual,issued) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          )
          .run(team, agent, me.id, now, ...values).lastInsertRowid,
      );
    }
    const event = (kind: string, detail: string, transition = false) =>
      db
        .prepare(
          "INSERT INTO events(lead,actor,agent,time,kind,detail,previous,destination,amount) VALUES(?,?,?,?,?,?,?,?,?)",
        )
        .run(
          id,
          me.id,
          agent,
          now,
          kind,
          detail,
          transition ? (old?.stage ?? null) : null,
          transition ? stage : null,
          transition ? actual : null,
        );
    if (!old || stage !== old.stage)
      event(
        old ? "Stage changed" : "Lead created",
        String(
          old
            ? db.prepare("SELECT label FROM stages WHERE name=?").get(old.stage)
                ?.label +
                " → " +
                config.label
            : config.label,
        ),
        true,
      );
    else if (actual !== old.actual)
      event("Premium updated", String(Number(actual) / 100));
    if ((old?.followup ?? "") !== followup)
      event("Follow-up", followup || "Cleared");
    if (field("note")) event("Note", field("note"));
    if (body.visit === true) event("Visit", "Visit logged");
    if (operation)
      db.prepare(
        "INSERT INTO sync_receipts(creator,operation,lead) VALUES(?,?,?)",
      ).run(me.id, operation, id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    if (
      String(e).includes("UNIQUE constraint failed: leads.team, leads.mobile")
    )
      return send(409, { error: "Mobile already exists in this team." });
    throw e;
  }
  return send(old ? 200 : 201, { id });
}
