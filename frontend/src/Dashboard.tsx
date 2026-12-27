import { DailyPlanner } from "./DailyPlanner";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigation } from "./navigation";
import { LoadingRing, Shimmer } from "./Loading";
import { CompletedTarget } from "./Success";
import { Icon } from "./Art";
const metrics = [
  ["leads", "added", "Leads added"],
  ["meetings", "visits", "Meetings held"],
  ["policies", "issued", "Policies issued"],
  ["premium", "collected", "Annual premium"],
] as const;
import type { Entry } from "../../backend/server/reports.ts";
const empty = {
  supervisor: "",
  stage: "",
  product: "",
  source: "",
  area: "",
  from: "",
  to: "",
};
type Result = {
  summary: Report[];
  all: Report[];
  options: Record<string, string[]>;
  count: number;
  page: number;
  details: (Entry & { time: string })[];
};
async function query(body: string, signal?: AbortSignal) {
  const r = await fetch("/api/reports", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body,
  });
  if (!r.ok) throw Error();
  return r.json();
}
type Report = {
  stale: number;
  supervisor: number;
  id: number;
  name: string;
  email: string;
  manager: string;
} & Record<(typeof metrics)[number][0], number | null> &
  Record<(typeof metrics)[number][1], number>;
const format = (n: number, money: boolean) =>
  money
    ? "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : n.toLocaleString("en-IN");
const currentMonth = () =>
  new Date(Date.now() + 330 * 60000).toISOString().slice(0, 7);

export function Dashboard({
  agent,
  officer,
}: {
  agent: boolean;
  officer: boolean;
}) {
  const nav = useNavigation();
  const {
    month = currentMonth(),
    selected = 0,
    metric = "",
    page = 1,
    editing = false,
  } = nav.page;
  const filters = { ...empty, ...nav.page.filters };
  const setMonth = (month: string) => nav.update({ month });
  const select = (selected: number) => nav.update({ selected });
  const setFilters = (filters: typeof empty) => nav.update({ filters });
  const setPage = (page: number) => nav.update({ page });
  const [result, setResult] = useState<Result>();
  const params = JSON.stringify({
    ...filters,
    metric,
    month,
    page,
    agent: selected,
  });
  const rows = result?.summary;
  function changeFilter(key: string, value: string) {
    message("");
    setFilters({ ...filters, [key]: value });
    setPage(1);
  }
  function openMetric(value: string) {
    if (!value) nav.back();
    else if (value !== metric) nav.push({ metric: value, page: 1 });
  }
  const exporter = useRef<AbortController | null>(null);
  useEffect(() => () => exporter.current?.abort(), []);
  async function download() {
    exporter.current?.abort();
    const controller = new AbortController();
    exporter.current = controller;
    try {
      const { csv } = await query(
        JSON.stringify({ ...JSON.parse(params), export: true }),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (typeof csv !== "string") throw Error();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
      );
      link.download = "leadtrack-" + metric + "-" + month + ".csv";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      if (!controller.signal.aborted)
        message("Export unavailable. Check access and retry.");
    }
  }

  const edit = (editing: boolean) => nav.update({ editing });
  const [saving, save] = useState(false);
  const [notice, message] = useState("");
  const [refresh, reload] = useState(0);
  useEffect(() => {
    let active = true;
    setResult(undefined);
    if (filters.from && filters.to && filters.from > filters.to) {
      message("From must be before or equal to Through.");
      return;
    }
    query(params)
      .then((data) => {
        if (active) setResult(data);
      })
      .catch(() => {
        if (active)
          message("Unable to load progress. Refresh or sign in again.");
      });
    return () => {
      active = false;
    };
  }, [params, refresh, filters.from, filters.to]);
  const person = rows?.find((r) => r.id === selected);
  const group = person ? [person] : (rows ?? []);
  const summary = group.length > 1;
  const missing = group.filter((r) => r.leads === null).length;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!person || saving) return;
    save(true);
    message("");
    try {
      const res = await fetch("/api/targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent: person.id,
          month,
          ...Object.fromEntries(new FormData(e.currentTarget)),
        }),
      });
      if (!res.ok) throw Error();
      edit(false);
      setResult(undefined);
      reload((n) => n + 1);
      message("Targets saved.");
    } catch {
      message("Could not save. Check target values and your access.");
    } finally {
      save(false);
    }
  }
  return (
    <section className="report">
      {agent && !metric && <DailyPlanner />}
      <div className="leadbar">
        <h2>Monthly progress</h2>
        <small>IST</small>
      </div>
      <div className="period">
        <label>
          Month
          <input
            type="month"
            required
            value={month}
            disabled={saving}
            onChange={(e) => {
              const next = e.target.value;
              if (next !== month && /^[1-9]\d{3}-\d{2}$/.test(next)) {
                setResult(undefined);
                setMonth(next);
                setPage(1);
                setFilters({ ...filters, from: "", to: "" });
                edit(false);
                message("");
              }
            }}
          />
        </label>
        {!agent && (
          <label>
            Agent
            <select
              disabled={saving}
              value={selected}
              onChange={(e) => {
                select(Number(e.target.value));
                setPage(1);
                edit(false);
                message("");
              }}
            >
              <option value="0">All agents</option>
              {result?.all
                .filter(
                  (r) =>
                    !filters.supervisor ||
                    r.supervisor === Number(filters.supervisor),
                )
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.manager} · {r.email}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      <details
        className="filters"
        open={!!nav.page.expanded}
        onToggle={(e) => {
          if (e.currentTarget.open !== !!nav.page.expanded)
            nav.update({ expanded: e.currentTarget.open });
        }}
      >
        <summary>Filter reports</summary>
        <div className="metrics">
          {!agent && (
            <label>
              DO / supervisor
              <select
                value={filters.supervisor}
                onChange={(e) => {
                  select(0);
                  edit(false);
                  changeFilter("supervisor", e.target.value);
                }}
              >
                <option value="">All supervisors</option>
                {[
                  ...new Map(
                    result?.all.map((a) => [a.supervisor, a.manager]),
                  ).entries(),
                ].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(["from", "to"] as const).map((k) => (
            <label key={k}>
              {k === "from" ? "From" : "Through"} (IST)
              <input
                type="date"
                value={filters[k]}
                min={k === "to" ? filters.from : undefined}
                max={k === "from" ? filters.to : undefined}
                onChange={(e) => changeFilter(k, e.target.value)}
              />
            </label>
          ))}
          {(["stage", "product", "source", "area"] as const).map((k) => (
            <label key={k}>
              {k[0].toUpperCase() + k.slice(1)}
              <select
                value={filters[k]}
                onChange={(e) => changeFilter(k, e.target.value)}
              >
                <option value="">All</option>
                {[...new Set([...(result?.options[k] ?? []), filters[k]])]
                  .filter(Boolean)
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </label>
          ))}
        </div>
        <p>
          Dates narrow the selected month. For stale leads they apply to the
          last activity across all months. Targets stay monthly.
        </p>
        <button
          className="light"
          onClick={() => {
            message("");
            setFilters(empty);
            select(0);
            setPage(1);
            edit(false);
          }}
        >
          Reset filters
        </button>
      </details>
      <Insights key={month} month={month} />
      {notice && <p role="status">{notice}</p>}
      {!rows ? (
        !notice ? (
          officer ? (
            <LoadingRing />
          ) : (
            <div
              role="status"
              aria-label="Loading progress"
              data-page-loading=""
              className="metrics"
            >
              {metrics.map(([key]) => (
                <article className="loadCard" data-tone={key} key={key}>
                  <Shimmer />
                  <Shimmer />
                  <Shimmer />
                </article>
              ))}
            </div>
          )
        ) : (
          <button
            onClick={() => {
              message("");
              reload((n) => n + 1);
            }}
          >
            Refresh
          </button>
        )
      ) : !rows.length ? (
        <p>No agents yet. Add an agent in Team to set targets.</p>
      ) : (
        <>
          <div className="leadbar">
            <b>{agent ? "My targets" : (person?.name ?? "Team totals")}</b>
            {!agent && person && !editing && (
              <button
                onClick={() => {
                  nav.push({ editing: true });
                  message("");
                }}
              >
                {person.leads === null ? "Set targets" : "Edit targets"}
              </button>
            )}
          </div>
          {editing && person && (
            <form onSubmit={submit}>
              <fieldset className="metrics" disabled={saving}>
                {metrics.map(([key, , label]) => (
                  <label key={key}>
                    {label}
                    {key === "premium" ? " (₹)" : ""}
                    <input
                      name={key}
                      required
                      type="number"
                      min="0"
                      max={key === "premium" ? "999999999999.99" : "999999999"}
                      step={key === "premium" ? "0.01" : "1"}
                      defaultValue={
                        person[key] === null
                          ? ""
                          : person[key] / (key === "premium" ? 100 : 1)
                      }
                    />
                  </label>
                ))}
              </fieldset>
              <div className="row">
                <button disabled={saving}>Save targets</button>
                <button
                  disabled={saving}
                  type="button"
                  className="light"
                  onClick={nav.back}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {missing > 0 && (
            <p>
              {summary
                ? missing +
                  " agents have no targets. Team percentages appear once every agent has targets."
                : "No targets set for this month."}
            </p>
          )}
          <div className="metrics">
            {metrics.map(([key, measure, label]) => {
              const actual = group.reduce((sum, r) => sum + r[measure], 0);
              const target = group.reduce((sum, r) => sum + (r[key] ?? 0), 0);
              const pct =
                missing || !target
                  ? null
                  : Math.round((actual * 1000) / target) / 10;
              return (
                <article key={key} data-tone={key}>
                  <span>
                    <Icon
                      name={
                        key === "meetings"
                          ? "Meetings"
                          : key === "leads"
                            ? "Leads"
                            : key
                      }
                    />
                    {label}
                  </span>
                  <button
                    className="metricValue"
                    aria-label={"Show " + label}
                    aria-pressed={metric === measure}
                    onClick={() => openMetric(measure)}
                  >
                    <strong>{format(actual, key === "premium")}</strong>
                  </button>
                  <progress
                    aria-label={label + " progress"}
                    max={100}
                    value={Math.min(100, pct ?? 0)}
                  />
                  <div className="leadbar">
                    <footer>
                      Target {missing ? "—" : format(target, key === "premium")}
                    </footer>
                    <em>
                      {!missing && target > 0 && actual >= target && (
                        <CompletedTarget />
                      )}
                      {pct === null ? "—" : pct + "%"}
                    </em>
                  </div>
                </article>
              );
            })}
          </div>
          <button className="light" onClick={() => openMetric("stale")}>
            Stale leads · {group.reduce((n, r) => n + r.stale, 0)}
          </button>
          <small>
            {" "}
            Open leads with no qualifying activity for 14 days or longer, as of
            today.
          </small>
          {metric && result && (
            <section className="details">
              <div className="leadbar">
                <h3>
                  {metrics.find((m) => m[1] === metric)?.[2] ?? "Stale leads"} ·{" "}
                  {result.count} records
                </h3>
                <button className="light" onClick={() => openMetric("")}>
                  Close details
                </button>
              </div>
              {metric === "visits" && (
                <p>Each visit or completed meeting has its own row.</p>
              )}
              {metric === "collected" && (
                <p>
                  Total{" "}
                  {format(
                    group.reduce((n, r) => n + r.collected, 0),
                    true,
                  )}
                </p>
              )}
              {result.count === 0 ? (
                <p>No matching records.</p>
              ) : (
                <button onClick={download}>
                  Download CSV · All {result.count}
                </button>
              )}
              {result.details.map((r) => (
                <article key={[r.lead, r.kind, r.item].join("-")}>
                  <b>
                    #{r.lead} · {r.title}
                  </b>{" "}
                  · {r.stage}
                  <p>
                    {r.kind} · {r.time} IST{" "}
                    {r.metric === "issued" && format(r.amount, true)}
                  </p>
                  <footer>
                    {[r.name, r.manager, r.area, r.product, r.source]
                      .filter(Boolean)
                      .join(" · ")}
                  </footer>
                </article>
              ))}
              {result.count > 10 && (
                <div className="row">
                  <button
                    disabled={result.page === 1}
                    onClick={() => setPage(result.page - 1)}
                  >
                    Previous
                  </button>{" "}
                  {result.page} / {Math.ceil(result.count / 10)}{" "}
                  <button
                    disabled={result.page * 10 >= result.count}
                    onClick={() => setPage(result.page + 1)}
                  >
                    Next
                  </button>
                </div>
              )}
            </section>
          )}
          {!group.some((r) => r.added || r.visits || r.issued) && (
            <p>No recorded activity for these metrics this month.</p>
          )}
          <footer>
            Meetings include visits and completed requests. Premium includes
            issued policies only.
          </footer>
          {!agent && !person && (
            <>
              <h3>Agent breakdown</h3>
              <p>Select an agent to view or set monthly targets.</p>
              {rows.map((r) => (
                <button
                  key={r.id}
                  className="leaditem"
                  onClick={() => {
                    nav.push({ selected: r.id, page: 1 });
                    message("");
                  }}
                >
                  <span>
                    {r.name} · {r.manager}
                    <footer>{r.email}</footer>
                  </span>
                  <em>
                    {r.issued} policies ·{" "}
                    {r.policies === null
                      ? "Set targets"
                      : "Target " + r.policies}{" "}
                    ›
                  </em>
                </button>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}

type Insight = {
  kind: "agent" | "stage";
  slot: number;
  title: string;
  total: number;
  size: number;
};
function Insights({ month }: { month: string }) {
  const nav = useNavigation();
  const [data, set] = useState<Insight[]>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/analytics/" + month, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const rows = await r.json();
        if (!controller.signal.aborted) set(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [month]);
  const funnel = data?.filter((r) => r.kind === "stage") ?? [],
    size = funnel[0]?.size ?? 0;
  return (
    <details
      className="insights"
      open={!!nav.page.insights}
      onToggle={(e) => {
        if (e.currentTarget.open !== !!nav.page.insights)
          nav.update({ insights: e.currentTarget.open });
      }}
    >
      <summary>Conversion funnel &amp; agent ranking</summary>
      <p>
        {month} · IST · All permitted agents, independent of detail filters.
      </p>
      {failed ? (
        <p role="alert">Analytics unavailable. Reopen Dashboard to retry.</p>
      ) : !data ? (
        <Shimmer label="Loading analytics" />
      ) : (
        <div className="grid">
          <section className="conversionFunnel">
            <h2>Conversion funnel</h2>
            <p>
              {size} leads created this month in your current scope. Each lead
              counts once per stage reached, including later progress.
            </p>
            {funnel.map((r) => (
              <div key={r.slot}>
                <div className="insightLine">
                  <span>{r.title}</span>
                  <strong>
                    {r.total} · {size ? ((100 * r.total) / size).toFixed(1) : 0}
                    %
                  </strong>
                </div>
                <progress
                  value={r.total}
                  max={size || 1}
                  aria-label={r.title}
                />
              </div>
            ))}
          </section>
          <section>
            <h2>Agent ranking</h2>
            <p>Policies issued this month. Equal counts share a rank.</p>
            {data
              .filter((r) => r.kind === "agent")
              .map((r) => (
                <div className="insightLine" key={r.size}>
                  <span>
                    #{r.slot} · {r.title}
                  </span>
                  <strong>{r.total}</strong>
                </div>
              ))}
          </section>
        </div>
      )}
    </details>
  );
}
