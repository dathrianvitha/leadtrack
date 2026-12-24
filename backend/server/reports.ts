type Agent = {
  id: number;
  name: string;
  email: string;
  supervisor: number;
  manager: string;
  leads: number | null;
  meetings: number | null;
  policies: number | null;
  premium: number | null;
};
export type Entry = Agent & {
  metric: "added" | "visits" | "issued" | "stale" | null;
  lead: number;
  title: string;
  kind: string;
  stamp: number;
  item: number;
  area: string;
  stage: string;
  product: string | null;
  source: string | null;
  amount: number;
};
function ist(time: number) {
  return new Date(time + 19800000).toISOString().slice(0, 19).replace("T", " ");
}
function cell(v: unknown) {
  let s = String(v ?? "");
  if (/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
function csv(rows: Entry[]) {
  return [
    [
      "Lead ID",
      "Lead",
      "Agent ID",
      "Agent",
      "Supervisor",
      "Stage",
      "Product",
      "Source",
      "Area",
      "Activity",
      "Event ID",
      "Time IST",
      "Premium INR",
    ],
    ...rows.map((r) => [
      r.lead,
      r.title,
      r.id,
      r.name,
      r.manager,
      r.stage,
      r.product,
      r.source,
      r.area,
      r.kind,
      r.item || "",
      ist(r.stamp),
      r.metric === "issued" ? (r.amount / 100).toFixed(2) : "",
    ]),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
export function report(rows: Entry[], b: Record<string, unknown>) {
  const fields = ["stage", "product", "source", "area"] as const;
  const choices = (key: (typeof fields)[number]) =>
    [
      ...new Set(rows.map((r) => r[key]).filter((x): x is string => !!x)),
    ].sort();
  const options = {
    stage: choices("stage"),
    product: choices("product"),
    source: choices("source"),
    area: choices("area"),
  };
  const agents = new Map<number, Agent>();
  for (const {
    id,
    name,
    email,
    manager,
    supervisor,
    leads,
    meetings,
    policies,
    premium,
  } of rows)
    agents.set(id, {
      id,
      name,
      email,
      manager,
      supervisor,
      leads,
      meetings,
      policies,
      premium,
    });
  const all = [...agents.values()];
  const summary = all
    .filter(
      (a) =>
        (!b.supervisor || Number(b.supervisor) === a.supervisor) &&
        (!b.agent || Number(b.agent) === a.id),
    )
    .map((a) => ({
      ...a,
      added: 0,
      visits: 0,
      issued: 0,
      collected: 0,
      stale: 0,
    }));
  const totals = new Map(summary.map((a) => [a.id, a]));
  const matches: Entry[] = [];
  const metric = b.metric === "collected" ? "issued" : b.metric;
  for (const r of rows) {
    const a = totals.get(r.id);
    if (!a || !r.metric || fields.some((k) => b[k] && b[k] !== r[k])) continue;
    const day = ist(r.stamp).slice(0, 10);
    if ((b.from && day < String(b.from)) || (b.to && day > String(b.to)))
      continue;
    a[r.metric]++;
    a.collected += r.amount;
    if (r.metric === metric) matches.push(r);
  }
  matches.sort(
    (a, b) => b.stamp - a.stamp || a.lead - b.lead || a.item - b.item,
  );
  if (b.export === true) return { csv: csv(matches) };
  const page = Math.min(
    Math.max(1, Math.trunc(Number(b.page)) || 1),
    Math.max(1, Math.ceil(matches.length / 10)),
  );
  return {
    summary,
    options,
    all,
    page,
    count: matches.length,
    details: matches
      .slice((page - 1) * 10, page * 10)
      .map((r) => ({ ...r, time: ist(r.stamp) })),
  };
}
