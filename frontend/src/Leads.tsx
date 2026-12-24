import { Icon } from "./Art";
import { useState, useEffect, type FormEvent } from "react";
type Lead = {
  id: number;
  name: string;
  mobile: string;
  agent: number;
  assigned: string;
  stage: string;
  followup: string;
  expected: number | null;
  actual: number | null;
  product: number | null;
  source: number | null;
  area: string;
  occupation: string;
  revision: number;
};
type List = {
  rows: Lead[];
  stages: string[];
  catalog: { id: number; name: string; kind: string; archived: number }[];
};
type Entry = {
  id: number;
  time: number;
  author: string;
  kind: string;
  detail: string;
  amount: number | null;
};
type Detail = { lead: Lead; history: Entry[] };
const rupees = (v?: number | null) => (v == null ? "" : (v / 100).toFixed(2));
export function Leads({
  role,
  agents,
}: {
  role: string;
  agents: { id: number; name: string; email: string }[];
}) {
  const [list, setList] = useState<List>();
  const [view, setView] = useState<Detail | "new" | null>(null);
  const [stage, setStage] = useState("New");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const readOnly = role === "do";
  const lead = view && view !== "new" ? view.lead : undefined;
  async function load(id?: number, body?: object) {
    setBusy(true);
    setError("");
    try {
      const endpoint = "/api/leads";
      const fetchData = async (url: string, data?: object) => {
        const r = await fetch(
          url,
          data
            ? {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
              }
            : undefined,
        );
        const json = await r.json();
        if (!r.ok)
          throw Error(
            json.error ||
              "Unable to access this lead. Refresh and sign in again.",
          );
        return json;
      };
      if (body)
        id = (await fetchData(endpoint + (id ? "/" + id : ""), body)).id;
      if (id) {
        const detail: Detail = await fetchData(endpoint + "/" + id);
        setStage(detail.lead.stage);
        setView(detail);
      } else {
        setList(await fetchData(endpoint));
        setView(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection failed. Retry.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    load(lead?.id, {
      ...Object.fromEntries(data),
      visit: data.has("visit"),
      revision: lead?.revision,
    });
  }
  const warning = error && <p role="alert">{error}</p>;
  if (!list)
    return (
      <section>
        {warning || "Loading leads…"}
        {error && <button onClick={() => load()}>Retry</button>}
      </section>
    );
  if (!view)
    return (
      <section>
        <div className="leadbar">
          <h2>Leads · {list.rows.length}</h2>
          {!readOnly && (
            <button
              disabled={busy || (role === "owner" && !agents.length)}
              onClick={() => {
                setError("");
                setStage("New");
                setView("new");
              }}
            >
              + Add lead
            </button>
          )}
        </div>
        {warning}
        {!list.rows.length && (
          <p>
            {role === "owner" && !agents.length
              ? "Create an agent in Team first."
              : "No leads yet."}
          </p>
        )}
        <div className="leadCards">
          {list.rows.map((l) => (
            <article key={l.id} className="prospect">
              <div className="customer">
                <span className="initials" aria-hidden="true">
                  {l.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <div>
                  <b>{l.name}</b>
                  <p>{l.area || l.mobile}</p>
                </div>
                <em className="stageTag" data-status={l.stage}>
                  {l.stage}
                </em>
              </div>
              <dl>
                <div>
                  <dt>Agent</dt>
                  <dd>{l.assigned}</dd>
                </div>
                <div>
                  <dt>{l.actual == null ? "Expected" : "Issued"} premium</dt>
                  <dd>
                    {(l.actual ?? l.expected) == null
                      ? "—"
                      : "₹" +
                        ((l.actual ?? l.expected ?? 0) / 100).toLocaleString(
                          "en-IN",
                          { maximumFractionDigits: 2 },
                        )}
                  </dd>
                </div>
                <div>
                  <dt>Follow-up</dt>
                  <dd>
                    {l.followup
                      ? new Date(l.followup + "T00:00:00").toLocaleDateString(
                          "en-IN",
                          { day: "numeric", month: "short", year: "numeric" },
                        )
                      : "Not set"}
                  </dd>
                </div>
              </dl>
              <div className="cardActions">
                <a
                  href={"tel:" + l.mobile}
                  aria-label={"Call " + l.name + " " + l.mobile}
                >
                  <Icon name="phone" />
                  {l.mobile}
                </a>
                <button disabled={busy} onClick={() => load(l.id)}>
                  View details <span aria-hidden="true">→</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  return (
    <>
      <button disabled={busy} className="light" onClick={() => load()}>
        ← All leads
      </button>
      <div className="grid leadgrid">
        <section>
          <h2>{lead?.name || "Add lead"}</h2>
          {lead && <p>Agent · {lead.assigned}</p>}
          <form key={lead?.revision ?? 0} onSubmit={save}>
            <fieldset disabled={readOnly || busy}>
              {!lead && role === "owner" && (
                <label>
                  Assign to
                  <select required name="agent">
                    <option value="">Select agent</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · {a.email}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Name *
                <input
                  name="name"
                  maxLength={80}
                  required
                  defaultValue={lead?.name}
                />
              </label>
              <label>
                Mobile *
                <input
                  name="mobile"
                  type="tel"
                  required
                  maxLength={24}
                  placeholder="10 digits, optional +91"
                  defaultValue={lead?.mobile}
                />
              </label>
              <label>
                Area
                <input name="area" maxLength={100} defaultValue={lead?.area} />
              </label>
              <label>
                Occupation
                <input
                  name="occupation"
                  maxLength={100}
                  defaultValue={lead?.occupation}
                />
              </label>
              {(["product", "source"] as const).map((k) => (
                <label key={k}>
                  {k === "product" ? "Product interest" : "Source"}
                  <select name={k} defaultValue={lead?.[k] ?? ""}>
                    <option value="">Unspecified</option>
                    {list.catalog
                      .filter(
                        (c) =>
                          c.kind.toLowerCase() === k &&
                          (!c.archived || c.id === lead?.[k]),
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
              <label>
                Expected annual premium (₹)
                <input
                  name="expected"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={rupees(lead?.expected)}
                />
              </label>
              <label>
                Stage
                <select
                  name="stage"
                  disabled={!lead}
                  value={stage}
                  onChange={(e) => setStage(e.target.value)}
                >
                  {list.stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              {stage === "Policy Issued" ? (
                <label>
                  Actual annual premium (₹) *
                  <input
                    name="actual"
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    defaultValue={rupees(lead?.actual)}
                  />
                </label>
              ) : (
                lead?.stage === "Policy Issued" && (
                  <p>
                    Saving will reverse issuance. The original amount stays in
                    history.
                  </p>
                )
              )}
              <label>
                Next follow-up
                <input
                  type="date"
                  name="followup"
                  defaultValue={lead?.followup}
                />
              </label>
              {!readOnly && (
                <>
                  <label>
                    Add a note
                    <textarea name="note" maxLength={1000} rows={3} />
                  </label>
                  <label>
                    <input type="checkbox" name="visit" /> Log a visit now
                  </label>
                </>
              )}
            </fieldset>
            {warning}
            {!readOnly && (
              <button disabled={busy}>
                {busy ? "Saving…" : lead ? "Save changes" : "Save lead"}
              </button>
            )}
          </form>
        </section>
        <section>
          <h2>Activity history</h2>
          {view === "new" ? (
            <p>Save this lead to start its timeline.</p>
          ) : (
            view.history.map((e) => (
              <article key={e.id}>
                <em>{e.kind}</em>
                <p>
                  {e.detail}
                  {e.amount != null && " · ₹" + rupees(e.amount)}
                </p>
                <footer>
                  {e.author} ·{" "}
                  {new Date(e.time).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  IST
                </footer>
              </article>
            ))
          )}
        </section>
      </div>
    </>
  );
}
