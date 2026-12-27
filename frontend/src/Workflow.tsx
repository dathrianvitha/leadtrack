import { useNavigation } from "./navigation";
import { Icon } from "./Art";
import { Shimmer } from "./Loading";
import { meetingBadge } from "./MeetingBadge";
import { useEffect, useState, type FormEvent } from "react";
import type { User } from "./main";
type Meeting = {
  id: number;
  title: string;
  sender: string;
  receiver: string;
  scheduled: number;
  status: string;
  reason: string | null;
  outcome: string | null;
};
export type Inbox = {
  rows: Meeting[];
  recipients: User[];
  leads: { id: number; name: string; mobile: string }[];
};
async function post(path: string, body: object) {
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      (await r.json()).error ||
        "Could not save. Refresh and check your access.",
    );
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Connection failed.";
}
export function Management({
  u,
  users,
  owner,
  load,
}: {
  u: User;
  users: User[];
  owner: boolean;
  load: () => Promise<void>;
}) {
  const [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  if (u.role === "owner") return null;
  async function change(action: string, destination?: number) {
    const target = users.find((x) => x.id === destination);
    if (
      !window.confirm(
        (target
          ? (action === "move"
              ? "Move " + u.name + " and all leads to "
              : "Reassign all leads from " + u.name + " to ") +
            target.name +
            " (" +
            target.email +
            ")"
          : "Deactivate " + u.name + " and block access immediately") +
          "? Open meetings will be cancelled.",
      )
    )
      return;
    setBusy(true);
    try {
      await post("team", { action, id: u.id, destination });
      await load();
      setNotice("Team updated.");
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  function transfer(action: string, targets: User[]) {
    return targets.length ? (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void change(
            action,
            Number(new FormData(e.currentTarget).get("destination")),
          );
        }}
      >
        <label>
          {action === "move" ? "New DO" : "New agent"}
          <select name="destination" required defaultValue="">
            <option value="">Choose a destination</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} · {t.email}
              </option>
            ))}
          </select>
        </label>
        <button disabled={busy}>
          {action === "move" ? "Move agent and leads" : "Reassign all leads"}
        </button>
      </form>
    ) : (
      <p>No eligible destination.</p>
    );
  }
  return (
    <>
      <details>
        <summary>
          {u.active ? "Manage member" : "Inactive · Manage member"}
        </summary>
        {!!u.active && (
          <button disabled={busy} onClick={() => change("deactivate")}>
            Deactivate
          </button>
        )}
        {u.role === "agent" &&
          !u.active &&
          transfer(
            "reassign",
            users.filter(
              (t) => t.active && t.role === "agent" && t.manager === u.manager,
            ),
          )}
        {u.role === "agent" &&
          owner &&
          transfer(
            "move",
            users.filter(
              (t) => t.active && t.role === "do" && t.id !== u.manager,
            ),
          )}
      </details>
      <small role="status">{notice}</small>
    </>
  );
}
export function Meetings({
  agent,
  onRead,
}: {
  agent: boolean;
  onRead?: (count: number) => void;
}) {
  const selected = useNavigation().page.meeting;
  const [data, setData] = useState<Inbox>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function refresh() {
    const badge = await meetingBadge().catch(() => null);
    const r = await fetch("/api/meetings");
    if (!r.ok) {
      setData(undefined);
      throw Error("Unable to open meetings. Sign in again.");
    }
    const inbox: Inbox = await r.json();
    if (selected)
      inbox.rows.sort(
        (a, b) => Number(b.id === selected) - Number(a.id === selected),
      );
    setData(inbox);
    if (badge?.ids.length)
      void meetingBadge(badge.ids)
        .then((data) => onRead?.(data.count))
        .catch(() => {});
    setError("");
  }
  useEffect(() => {
    refresh().catch((e) => setError(message(e)));
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>, id?: number) {
    e.preventDefault();
    const form = e.currentTarget,
      values = new FormData(form),
      action = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement)
        ?.value;
    const time = values.get("scheduled");
    setBusy(true);
    try {
      await post("meetings", {
        action,
        id: id ?? Number(values.get("lead")),
        destination: Number(values.get("destination")),
        note: values.get("note"),
        scheduled: time ? Date.parse(time + ":00+05:30") : undefined,
      });
      form.reset();
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const date = (
    <label>
      Meeting time (IST)
      <input name="scheduled" type="datetime-local" required />
    </label>
  );
  return (
    <section>
      <h2>{agent ? "My meetings" : "Meeting inbox"}</h2>
      <button
        disabled={busy}
        onClick={() => refresh().catch((e) => setError(message(e)))}
      >
        Refresh meetings
      </button>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <Shimmer label="Loading meetings" />}
      {data &&
        agent &&
        (data.leads.length ? (
          <form onSubmit={(e) => submit(e)}>
            <label>
              Lead
              <select name="lead" required>
                {data.leads.map((l) => (
                  <option value={l.id} key={l.id}>
                    {l.name} · {l.mobile}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Send request to
              <select name="destination" required defaultValue="">
                <option value="">Choose one recipient</option>
                {data.recipients.map((u) => (
                  <option value={u.id} key={u.id}>
                    {u.name} · {u.role === "owner" ? "Master Admin" : "DO"}
                  </option>
                ))}
              </select>
            </label>
            {date}
            <button value="request" disabled={busy}>
              Request meeting
            </button>
          </form>
        ) : (
          <p>Add a lead first to request a meeting.</p>
        ))}
      {data && !data.rows.length && <p>No meetings yet.</p>}
      {data?.rows.map((m) => (
        <article key={m.id}>
          <b>
            {m.title}{" "}
            <em className="badge" data-status={m.status}>
              {m.status === "Accepted" && (
                <span className="acceptedCalendar">
                  <Icon name="Meetings" />
                </span>
              )}
              {m.status}
            </em>
          </b>
          <p>
            {m.sender} → {m.receiver}
          </p>
          <p>
            {new Date(m.scheduled).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}{" "}
            IST
          </p>
          {m.reason && <p>Reason · {m.reason}</p>}
          {m.outcome && <p>Outcome · {m.outcome}</p>}
          {!agent && m.status === "Pending" && (
            <>
              <form onSubmit={(e) => submit(e, m.id)}>
                <button value="accept" disabled={busy}>
                  Accept
                </button>
              </form>
              {["Reschedule", "Decline"].map((label) => (
                <details key={label}>
                  <summary>{label}</summary>
                  <form onSubmit={(e) => submit(e, m.id)}>
                    {label === "Reschedule" && date}
                    <label>
                      Reason
                      <input name="note" required maxLength={1000} />
                    </label>
                    <button disabled={busy} value={label.toLowerCase()}>
                      Confirm {label.toLowerCase()}
                    </button>
                  </form>
                </details>
              ))}
            </>
          )}
          {!agent && ["Accepted", "Rescheduled"].includes(m.status) && (
            <form onSubmit={(e) => submit(e, m.id)}>
              <label>
                Outcome after meeting
                <input name="note" required maxLength={1000} />
              </label>
              <button disabled={busy} value="complete">
                Complete meeting
              </button>
            </form>
          )}
        </article>
      ))}
    </section>
  );
}
