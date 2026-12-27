import type { Outbox, Pending } from "./outbox";
import { useNavigation } from "./navigation";
import { Shimmer } from "./Loading";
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
export type List = {
  config?: import("./Stages").Stage[];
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
  onSuccess,
  queue,
  role,
  agents,
}: {
  onSuccess: (label: string, policy: boolean) => void;
  queue: Outbox;
  role: string;
  agents: { id: number; name: string; email: string }[];
}) {
  const nav = useNavigation();
  const [editing, edit] = useState<Pending>();

  const [list, setList] = useState<List>();
  const [view, setView] = useState<Detail | "new" | null>(null);
  const [stage, setStage] = useState("New");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const readOnly = role === "do";
  const lead = view && view !== "new" ? view.lead : undefined;
  const draft = view === "new" ? editing?.fields : undefined;
  async function load(id?: number, body?: object) {
    if (!id && !body && !queue.online && role === "agent") {
      edit(queue.rows.find((row) => row.operation === nav.page.correction));
      setView(nav.page.lead === "new" ? "new" : null);
      setError("");
      return;
    }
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
      if (body) {
        id = (await fetchData(endpoint + (id ? "/" + id : ""), body)).id;
        nav.update({ lead: id, correction: undefined });
        if (!lead) onSuccess("Lead saved", false);
        else if (!won(lead.stage) && won(stage))
          onSuccess(info(stage)?.label ?? stage, true);
      }
      if (id) {
        const detail: Detail = await fetchData(endpoint + "/" + id);
        setStage(detail.lead.stage);
        setView(detail);
      } else {
        const loaded: List = await fetchData(endpoint);
        if (typeof nav.page.lead === "number") {
          const detail: Detail = await fetchData(
            endpoint + "/" + nav.page.lead,
          );
          setView(detail);
          setStage(detail.lead.stage);
        } else if (nav.page.lead === "new") {
          edit(queue.rows.find((row) => row.operation === nav.page.correction));
          setStage(loaded.stages[0] ?? "New");
          setView("new");
        } else setView(null);
        setList(loaded);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connection failed. Retry.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!view) load();
  }, [queue.revision, queue.online]);
  const available =
    list ??
    (role === "agent" &&
    (!queue.online || error || view === "new" || queue.rows.length)
      ? { rows: [], catalog: [], stages: ["New"] }
      : undefined);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    if (!lead && role === "agent" && queue.enabled) {
      const fields = Object.fromEntries(
        Array.from(data, ([key, value]) => [key, String(value)]),
      );
      if (
        !fields.name.trim() ||
        !/^([+]91)?[0-9]{10}$/.test(fields.mobile.replace(/[ -]/g, ""))
      ) {
        setError("Check name and enter 10 mobile digits with optional +91.");
        return;
      }
      setBusy(true);
      queue
        .enqueue(
          { ...fields, visitFlag: data.has("visit") ? "yes" : "no" },
          editing,
        )
        .then(() => {
          edit(undefined);
          if (!queue.online) onSuccess("Lead saved on device", false);
          delete form.dataset.dirty;
          nav.update({ lead: undefined, correction: undefined });
          nav.back();
          setError("");
        })
        .catch(() =>
          setError(
            "Not saved. Check available device storage or reopen the pending lead.",
          ),
        )
        .finally(() => setBusy(false));
      return;
    }
    load(lead?.id, {
      ...Object.fromEntries(data),
      visit: data.has("visit"),
      revision: lead?.revision,
    });
  }
  const info = (key: string) => list?.config?.find((s) => s.name === key);
  const won = (key: string) =>
    info(key)?.category === "won" || (!info(key) && key === "Policy Issued");
  const warning = error && <p role="alert">{error}</p>;
  if (!available)
    return (
      <section>
        {warning || <Shimmer label="Loading leads" />}
        {error && <button onClick={() => load()}>Retry</button>}
      </section>
    );
  if (!view)
    return (
      <section>
        <div className="leadbar">
          <h2>Leads · {available.rows.length}</h2>
          {!readOnly && (
            <button
              disabled={
                busy ||
                (role === "owner" && !agents.length) ||
                (role === "agent" && !queue.enabled && !queue.online)
              }
              onClick={() => {
                setError("");
                setStage(list?.stages[0] ?? "New");
                edit(undefined);
                nav.push({ lead: "new" });
                setView("new");
              }}
            >
              + Add lead
            </button>
          )}
        </div>
        {warning}
        {!list && queue.online && error && (
          <button onClick={() => load()}>Retry</button>
        )}
        {queue.rows.map((row) => (
          <article key={row.operation} className="pendingLead">
            <strong>{row.fields.name}</strong>
            <p>
              {row.problem
                ? "Needs attention · " + row.problem
                : "Pending sync"}
            </p>
            {row.problem && (
              <>
                <button
                  disabled={busy}
                  onClick={() => {
                    nav.push({ lead: "new", correction: row.operation });
                    edit(row);
                    setStage(list?.stages[0] ?? "New");
                    setError("");
                    setView("new");
                  }}
                >
                  Correct lead
                </button>
                <button className="light" onClick={() => queue.dismiss(row)}>
                  Discard
                </button>
              </>
            )}
          </article>
        ))}
        {!list ? (
          <p>Reconnect to load your existing leads.</p>
        ) : (
          !available.rows.length && (
            <p>
              {role === "owner" && !agents.length
                ? "Create an agent in Team first."
                : "No leads yet."}
            </p>
          )
        )}
        <div className="leadCards">
          {available.rows.map((l) => (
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
                  {info(l.stage)?.label ?? l.stage}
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
                <button
                  disabled={busy}
                  onClick={() => {
                    if (nav.push({ lead: l.id })) void load(l.id);
                  }}
                >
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
      <button disabled={busy} className="light" onClick={nav.back}>
        {nav.page.planner ? "← Daily plan" : "← All leads"}
      </button>
      <div className="grid leadgrid">
        <section>
          <h2>{lead?.name || (editing ? "Correct lead" : "Add lead")}</h2>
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
                  defaultValue={lead?.name ?? draft?.name}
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
                  defaultValue={lead?.mobile ?? draft?.mobile}
                />
              </label>
              <label>
                Area
                <input
                  name="area"
                  maxLength={100}
                  defaultValue={lead?.area ?? draft?.area}
                />
              </label>
              <label>
                Occupation
                <input
                  name="occupation"
                  maxLength={100}
                  defaultValue={lead?.occupation ?? draft?.occupation}
                />
              </label>
              {(["product", "source"] as const).map((k) => (
                <label key={k}>
                  {k === "product" ? "Product interest" : "Source"}
                  <select name={k} defaultValue={lead?.[k] ?? draft?.[k] ?? ""}>
                    <option value="">Unspecified</option>
                    {available.catalog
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
                  defaultValue={draft?.expected ?? rupees(lead?.expected)}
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
                  {Array.from(
                    new Set([
                      ...available.stages,
                      ...(lead ? [lead.stage] : []),
                    ]),
                  ).map((s) => (
                    <option key={s} value={s}>
                      {info(s)?.label ?? s}
                    </option>
                  ))}
                </select>
              </label>
              {won(stage) ? (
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
                lead &&
                won(lead.stage) && (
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
                  defaultValue={lead?.followup ?? draft?.followup}
                />
              </label>
              {!readOnly && (
                <>
                  <label>
                    Add a note
                    <textarea
                      defaultValue={draft?.note}
                      name="note"
                      maxLength={1000}
                      rows={3}
                    />
                  </label>
                  <label>
                    <input
                      defaultChecked={draft?.visitFlag === "yes"}
                      type="checkbox"
                      name="visit"
                    />{" "}
                    Log a visit now
                  </label>
                </>
              )}
            </fieldset>
            {warning}
            {!readOnly && (
              <button disabled={busy}>
                {busy
                  ? "Saving…"
                  : lead
                    ? "Save changes"
                    : role === "agent" && queue.enabled && !queue.online
                      ? "Save on device"
                      : "Save lead"}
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
