import { useEffect, useState, type FormEvent } from "react";
const metrics = [
  ["leads", "added", "Leads added"],
  ["meetings", "visits", "Meetings held"],
  ["policies", "issued", "Policies issued"],
  ["premium", "collected", "Annual premium"],
] as const;
type Report = {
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

export function Dashboard({ agent }: { agent: boolean }) {
  const [month, setMonth] = useState(currentMonth);
  const [selected, select] = useState(0);
  const [rows, setRows] = useState<Report[]>();
  const [editing, edit] = useState(false);
  const [saving, save] = useState(false);
  const [notice, message] = useState("");
  const [refresh, reload] = useState(0);
  useEffect(() => {
    let active = true;
    fetch("/api/dashboard/" + month)
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (active) setRows(data);
      })
      .catch(() => {
        if (active)
          message("Unable to load progress. Refresh or sign in again.");
      });
    return () => {
      active = false;
    };
  }, [month, refresh]);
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
      setRows(undefined);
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
                setRows(undefined);
                setMonth(next);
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
                edit(false);
                message("");
              }}
            >
              <option value="0">All agents</option>
              {rows?.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.manager} · {r.email}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {!rows ? (
        !notice ? (
          "Loading progress…"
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
                  edit(true);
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
                  onClick={() => edit(false)}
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
                <article key={key}>
                  <span>{label}</span>
                  <strong>{format(actual, key === "premium")}</strong>
                  <progress
                    aria-label={label + " progress"}
                    max={100}
                    value={Math.min(100, pct ?? 0)}
                  />
                  <div className="leadbar">
                    <footer>
                      Target {missing ? "—" : format(target, key === "premium")}
                    </footer>
                    <em>{pct === null ? "—" : pct + "%"}</em>
                  </div>
                </article>
              );
            })}
          </div>
          {!group.some((r) => r.added || r.visits || r.issued) && (
            <p>No recorded activity for these metrics this month.</p>
          )}
          <footer>
            Meetings include visits and completed requests. Premium includes issued policies only.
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
                    select(r.id);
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
