import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
type Row = Record<string, SQLOutputValue>;
type Send = (status: number, data?: unknown) => void;
const monthFormat = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

export function dashboard(
  db: DatabaseSync,
  me: Row,
  month: string,
  send: Send,
  analytics = false,
) {
  if (!monthFormat.test(month)) return send(400);
  const [year, m] = month.split("-").map(Number);
  // Midnight in India is 18:30 UTC on the preceding date.
  const start = Date.UTC(year, m - 1, 1, 0, -330);
  const end = Date.UTC(year, m, 1, 0, -330);
  if (analytics)
    return send(
      200,
      db
        .prepare(
          `WITH permitted AS (
 SELECT u.id,u.name FROM users u WHERE u.active AND u.role='agent'
 AND (:role='owner' OR (:role='do' AND u.manager=:uid) OR u.id=:uid)
), cohort AS (
 SELECT l.id FROM leads l JOIN permitted a ON a.id=l.agent WHERE l.created>=:lo AND l.created<:hi
), counts AS (
 SELECT a.id,a.name,count(l.id) AS n FROM permitted a LEFT JOIN leads l
 ON l.issued>=:lo AND l.issued<:hi AND coalesce((SELECT e.agent FROM events e JOIN stages s ON s.name=e.destination
 WHERE e.lead=l.id AND s.category='won' ORDER BY e.id DESC LIMIT 1),l.agent)=a.id
 GROUP BY a.id,a.name
), reached AS (
 SELECT e.destination,count(DISTINCT e.lead) AS n FROM events e JOIN cohort c ON c.id=e.lead GROUP BY e.destination
)
SELECT 'stage' AS kind,s.position AS slot,s.label AS title,coalesce(r.n,0) AS total,(SELECT count(*) FROM cohort) AS size
 FROM stages s LEFT JOIN reached r ON r.destination=s.name WHERE s.enabled=1 OR r.n>0
UNION ALL
SELECT 'agent',rank() OVER(ORDER BY n DESC),name,n,id FROM counts
ORDER BY 1,2,3,5`,
        )
        .all({ lo: start, hi: end, uid: me.id, role: me.role }),
    );
  const rows = db
    .prepare(
      `
 SELECT u.id,u.name,u.email, supervisor.name AS manager,
 t.leads, t.meetings, t.policies, t.premium,
 (SELECT count(*) FROM leads WHERE coalesce((SELECT e.agent FROM events e WHERE e.lead=leads.id AND e.kind='Reassigned' ORDER BY e.id LIMIT 1),agent)=u.id AND created>=:start AND created<:end) AS added,
 (SELECT count(*) FROM events WHERE agent=u.id AND kind='Visit' AND time>=:start AND time<:end) + (SELECT count(*) FROM meetings WHERE requester=u.id AND completed>=:start AND completed<:end) AS visits,
 (SELECT count(*) FROM leads WHERE coalesce((SELECT e.agent FROM events e WHERE e.lead=leads.id AND e.destination IN (SELECT name FROM stages WHERE category='won') ORDER BY e.id DESC LIMIT 1),agent)=u.id AND issued>=:start AND issued<:end) AS issued,
 (SELECT coalesce(sum(actual),0) FROM leads WHERE coalesce((SELECT e.agent FROM events e WHERE e.lead=leads.id AND e.destination IN (SELECT name FROM stages WHERE category='won') ORDER BY e.id DESC LIMIT 1),agent)=u.id AND issued>=:start AND issued<:end) AS collected
 FROM users u JOIN users supervisor ON supervisor.id=u.manager
 LEFT JOIN targets t ON t.agent=u.id AND t.month=:month
 WHERE u.active AND u.role='agent' AND (:role='owner' OR (:role='do' AND u.manager=:id) OR (:role='agent' AND u.id=:id))
 ORDER BY supervisor.name,u.name,u.id
 `,
    )
    .all({ start, end, month, role: me.role, id: me.id });
  return send(200, rows);
}

export function setTarget(
  db: DatabaseSync,
  me: Row,
  b: Record<string, unknown>,
  send: Send,
) {
  if (
    me.role === "agent" ||
    typeof b.agent !== "number" ||
    !db
      .prepare(
        "SELECT id FROM users WHERE active AND id=? AND role='agent' AND (?='owner' OR manager=?)",
      )
      .get(b.agent, me.role, me.id)
  )
    return send(403);
  const { month, leads, meetings, policies, premium } = b;
  if (
    typeof month !== "string" ||
    !monthFormat.test(month) ||
    typeof premium !== "string" ||
    !/^\d{1,12}(\.\d{1,2})?$/.test(premium) ||
    ![leads, meetings, policies].every(
      (n) => typeof n === "string" && /^\d{1,9}$/.test(n),
    )
  )
    return send(400);
  db.prepare(
    `INSERT INTO targets(agent,month,leads,meetings,policies,premium)
 VALUES(?,?,?,?,?,?) ON CONFLICT(agent,month) DO UPDATE SET
 leads=excluded.leads,meetings=excluded.meetings,policies=excluded.policies,premium=excluded.premium`,
  ).run(
    b.agent,
    month,
    Number(leads),
    Number(meetings),
    Number(policies),
    Math.round(Number(premium) * 100),
  );
  return send(200);
}
