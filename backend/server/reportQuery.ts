import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import { report, type Entry } from "./reports.ts";
const query = `WITH activity AS (
 SELECT l.id AS lead,l.agent,'added' AS metric,'Created' AS kind,l.created AS stamp,0 AS item
 FROM leads l WHERE NOT EXISTS (SELECT 1 FROM events e WHERE e.lead=l.id AND e.kind='Reassigned')
 UNION ALL
 SELECT lead,agent,'visits','Visit',time,id FROM events WHERE kind='Visit'
 UNION ALL
 SELECT lead,requester,'visits','Meeting',completed,id FROM meetings WHERE completed IS NOT NULL
 UNION ALL
 SELECT l.id,l.agent,'issued','Issued',l.issued,0 FROM leads l WHERE l.issued IS NOT NULL
 AND coalesce((SELECT e.agent FROM events e WHERE e.lead=l.id AND e.destination IN (SELECT name FROM stages WHERE category='won') ORDER BY e.id DESC LIMIT 1),l.agent)=l.agent
 UNION ALL
 SELECT l.id,l.agent,'stale','Last activity',coalesce((SELECT max(e.time) FROM events e WHERE e.lead=l.id AND e.kind IN ('Stage changed','Note','Visit','Follow-up') AND e.time>l.created),l.created),0
 FROM leads l WHERE l.stage IN (SELECT name FROM stages WHERE category='open')
), details AS (
 SELECT a.*,l.name AS title,(SELECT label FROM stages WHERE name=l.stage) AS stage,l.area,p.name AS product,s.name AS source,
 CASE WHEN a.metric='issued' THEN l.actual ELSE 0 END AS amount
 FROM activity a JOIN leads l ON l.id=a.lead AND l.agent=a.agent
 LEFT JOIN catalog p ON p.id=l.product LEFT JOIN catalog s ON s.id=l.source
 WHERE (a.metric='stale' AND a.stamp<=:cutoff) OR (a.metric<>'stale' AND a.stamp>=:lo AND a.stamp<:hi)
)
SELECT u.id,u.name,u.email,u.manager AS supervisor,m.name AS manager,
 t.leads,t.meetings,t.policies,t.premium,d.*
 FROM users u JOIN users m ON u.manager=m.id
 LEFT JOIN targets t ON t.agent=u.id AND t.month=:month
 LEFT JOIN details d ON d.agent=u.id
 WHERE u.active AND u.role='agent' AND (:role='owner' OR (:role='do' AND u.manager=:uid) OR u.id=:uid)
 ORDER BY m.name,u.name,u.id,d.stamp DESC,d.lead,d.kind,d.item`;
export function localReport(
  db: DatabaseSync,
  me: Record<string, SQLOutputValue>,
  body: Record<string, unknown>,
) {
  const month = String(body.month);
  if (!/^[1-9]\d{3}-(0[1-9]|1[012])$/.test(month)) throw Error();
  const [y, m] = month.split("-").map(Number);
  const rows = db.prepare(query).all({
    month,
    lo: Date.UTC(y, m - 1, 1, 0, -330),
    hi: Date.UTC(y, m, 1, 0, -330),
    cutoff: Date.now() - 14 * 86400000,
    role: me.role,
    uid: me.id,
  });
  return report(rows as unknown as Entry[], body);
}
