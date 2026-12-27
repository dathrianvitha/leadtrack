import type { List } from "./Leads";
import type { Inbox } from "./Workflow";

export const dayIST = (ms: number) =>
  new Date(ms + 330 * 60000).toISOString().slice(0, 10);
export function dailyPlan(leads: List, inbox: Inbox, now: number) {
  const today = dayIST(now);
  const open = new Set(
    leads.config?.filter((s) => s.category === "open").map((s) => s.name),
  );
  const followups = leads.rows
    .filter((l) => l.followup && l.followup <= today && open.has(l.stage))
    .sort(
      (a, b) =>
        a.followup.localeCompare(b.followup) || a.name.localeCompare(b.name),
    )
    .map((l) => ({
      lead: l.id,
      title: l.name,
      overdue: l.followup < today,
      date: l.followup,
    }));
  const meetings = inbox.rows
    .filter(
      (m) =>
        ["Accepted", "Rescheduled", "Completed"].includes(m.status) &&
        dayIST(m.scheduled) === today,
    )
    .sort((a, b) => a.scheduled - b.scheduled);
  return { today, followups, meetings };
}
