import { Icon } from "./Art";
import { useEffect, useState } from "react";
import { useNavigation } from "./navigation";
import { dailyPlan, dayIST } from "./planner";
import { Shimmer } from "./Loading";
import type { List } from "./Leads";
import type { Inbox } from "./Workflow";

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal, cache: "no-store" });
  if (!response.ok) throw Error();
  return response.json();
}
export function DailyPlanner() {
  const nav = useNavigation();
  const [plan, setPlan] = useState<ReturnType<typeof dailyPlan>>();
  const [failed, fail] = useState(false);
  const [revision, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fail(false);
    setPlan(undefined);
    Promise.all([
      read<List>("/api/leads", signal),
      read<Inbox>("/api/meetings", signal),
    ])
      .then(([leads, inbox]) => {
        if (!signal.aborted) setPlan(dailyPlan(leads, inbox, Date.now()));
      })
      .catch(() => {
        if (!signal.aborted) fail(true);
      });
    const refresh = () => reload((n) => n + 1);
    const midnight = setTimeout(
      refresh,
      Date.parse(dayIST(Date.now()) + "T00:00:00+05:30") +
        86400000 -
        Date.now() +
        50,
    );
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      clearTimeout(midnight);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [revision]);
  if (failed)
    return (
      <article role="alert">
        Daily plan unavailable. Check your connection.{" "}
        <button className="light" onClick={() => reload((n) => n + 1)}>
          Retry plan
        </button>
      </article>
    );
  if (!plan) return <Shimmer label="Loading daily plan" />;
  const { followups, meetings, today } = plan;
  const overdue = followups.filter((f) => f.overdue).length;
  const pending = meetings.filter((m) => m.status !== "Completed");
  const count = followups.length + pending.length;
  const open = nav.page.planner;
  const format = (date: string) =>
    new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <article className="dayPlan" aria-label="Smart Daily Planner">
      <div className="planHead">
        <h2>
          <Icon name="Meetings" />
          Today's plan
        </h2>
        <time dateTime={today}>{format(today)} · IST</time>
      </div>
      <div className="planCounts">
        <span>
          <strong>{overdue}</strong>Overdue
        </span>
        <span>
          <strong>{followups.length - overdue}</strong>Due today
        </span>
        <span>
          <strong>{pending.length}</strong>Meetings
        </span>
      </div>
      {!count && (
        <p>No outstanding follow-ups or confirmed meetings for today.</p>
      )}
      {(count > 0 || meetings.length > 0) && (
        <button
          className="planToggle"
          aria-expanded={!!open}
          onClick={() => nav.update({ planner: !open })}
        >
          {open
            ? "Hide plan"
            : count
              ? "Start My Day"
              : "View completed meetings"}
        </button>
      )}
      {open && (
        <>
          {meetings.length > 0 && <h3>Meetings · IST</h3>}
          {meetings.map((m) => (
            <button
              className="planTask"
              key={m.id}
              onClick={() => nav.push({ tab: "Meetings", meeting: m.id })}
            >
              <span>
                {m.title}
                <small>
                  {m.status === "Completed" ? "✓ Completed" : m.status} ·{" "}
                  {m.receiver}
                </small>
              </span>
              <time>
                {new Date(m.scheduled).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/Kolkata",
                })}
              </time>
            </button>
          ))}
          {followups.length > 0 && (
            <>
              <h3>Follow-ups</h3>
              <small>After contact, clear or update the follow-up date.</small>
            </>
          )}
          {followups.map((f) => (
            <button
              className="planTask"
              key={f.lead}
              onClick={() =>
                nav.push({ tab: "Leads", lead: f.lead, planner: true })
              }
            >
              <span>
                {f.title}
                <small className={f.overdue ? "planDue planLate" : "planDue"}>
                  {f.overdue ? "Overdue · " + format(f.date) : "Due today"}
                </small>
              </span>
            </button>
          ))}
        </>
      )}
    </article>
  );
}
