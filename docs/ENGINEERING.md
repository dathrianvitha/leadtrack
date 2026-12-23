# Proposed engineering contracts

React and strict TypeScript are required. Proposed implementation uses Vite, Supabase Auth and Postgres with row-level security, and Vercel hosting with server functions for privileged actions. These are design choices. Check [open decisions](DECISIONS.md) before implementing. Add each component in its [phase](PHASES.md).

## Boundaries

- Keep routes and UI separate from domain validation, reporting calculations and the data client. Share domain types and validation between forms and server operations. Regenerate database types after schema changes.
- Authenticate each request and resolve active membership from trusted records. Ignore client-supplied roles. Default to denial. Apply database policies to every exposed table and preserve caller scope in views and functions.
- Use a server-only identity administration path for provisioning. Authorize the caller before privileged operations. Restrict a DO to creating agents on their own team. Recover or disable a partially created identity if membership creation fails.
- The owner sees all lead data. A DO sees leads belonging to their team. An agent sees only assigned leads. Apply the same scope to child records. For meeting inboxes use recipient identity, even for the owner. Requesters see their own status. Keep target editing with the supervising DO or owner.
- Return safe field errors for invalid input, a generic conflict for duplicates and no record details on denial. Avoid logging contact data, session tokens or secrets.

## Logical schema

Use stable IDs, foreign keys, server timestamps and nonnegative decimal money values. Store instants in UTC and date-only follow-ups as dates. Preserve referenced records when accounts become inactive.

| Records | Key fields and constraints |
| --- | --- |
| profiles, teams | Auth user ID, role, active flag. Team has a manager ID. Agents belong to one team. Restrict role and membership updates. |
| products, sources | ID, display name, active flag. Archive referenced options. |
| stages | ID, label, position, open/won/lost classification, active flag. Seed the exact PRD sequence with Policy Issued as won and Lost as lost. |
| leads | ID, team, assigned agent, creator, created time, name, normalized mobile, area, occupation, source, product interest, expected and actual annual premium, stage, next follow-up, issued time, revision. Unique team plus normalized mobile. Enforce agent/team consistency. |
| stage_history | Lead, old/new stage IDs, label snapshots, actor, credited agent, time and issuance amount when applicable. Append only. |
| activities | Lead, actor, credited agent, kind, note or follow-up change, event time. Store visits separately from scheduled meetings by kind. |
| targets | Unique agent plus IST month start date. Lead, meeting and policy counts plus premium target. |
| meetings | Lead, requester, recipient, requested and scheduled times, status, reason, outcome and completion time. |
| transfers | Entity, previous and new assignment, actor and timestamp. Preserve original authorship. |
| sync_receipts | Unique creator plus client operation ID, resulting lead ID. Commit with lead creation. |

## Operations and invariants

| Operation | Contract |
| --- | --- |
| Create lead | Resolve assignment on server. Validate Q1, choose first active open stage and enforce database uniqueness even for concurrent submissions. Return ID and revision. |
| Update lead | Check ownership and expected revision. Reject stale edits with a refresh prompt. Append note, visit or follow-up activity with server time. |
| Change stage | Lock lead, validate destination, write history and update current state in one transaction. On entry to won require actual premium and set issued time. On exit clear current issuance fields while retaining history. Avoid double counting won-to-won edits. |
| Set targets | Authorize supervisor and upsert all four values for one agent and month. Reject negative or fractional counts. |
| Request meeting | Validate lead and recipient. Requested can become accepted, rescheduled or declined. Require reasons for reschedule and decline. Accepted or rescheduled meetings can complete with an outcome once. |
| Deactivate or transfer | Check active status on each request and revoke sessions. Retain lead assignments until transferred. Move each agent and related team keys atomically. On destination duplicate, roll back and report a conflict. Block DO deactivation while any agents remain. |
| Configure stages | Restrict to owner. Protect referenced stages including history. Maintain at least one active open starting stage. Refresh both clients after changes. |

## Reporting

Build a single authorized dataset per metric. Apply scope first, then date, DO, agent, stage, product, source and area. Use inclusive start and exclusive next-month start in Asia/Kolkata. For custom inclusive date ranges use the next local midnight as the exclusive end.

- Leads use creation time. Meetings combine visits and completed meetings by distinct event ID. A scheduled meeting alone adds zero. Policies use current won records by issued time. Sum their actual premium for premium progress.
- For positive targets calculate 100 × actual / target. Keep precise values for totals and round only for display. See Q2–Q4 and Q7.
- For staleness use the latest of creation, stage change, note, visit and follow-up update times. Exclude won and lost. A future follow-up date itself does not reset the clock.
- Return totals and paged details from the same filter definition. Export all matching rows with the same scope and metric values. Escape CSV delimiters, quotes and line breaks and neutralize spreadsheet formulas in text cells.

## Offline extension

P6 caches public static assets only. P7 adds a user-partitioned IndexedDB queue. Assign an operation ID before saving. Retry the same ID after network loss or restart. Check the authorized receipt before checking mobile uniqueness. Return the original success on replay. A different operation with a duplicate mobile remains a visible conflict. Pause on expired sessions and never replay under another identity. Preserve queue data across upgrades and follow Q5 on logout.
