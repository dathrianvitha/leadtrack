# Delivery plan

Each phase depends on the preceding gate. Test IDs refer to [QA](QA.md). Each gate also requires the shared completion checks below. The numbering is a proposed work sequence within the [PRD](../PRD.md) priorities.

## Must-have

### P1 — Foundation, login and teams · M1, M4

- [x] Establish strict React/TypeScript, reproducible scripts, environment placeholders and local setup instructions.
- [x] Create migrations, synthetic fixtures, first-owner setup and server-enforced role policies. Disable public registration.
- [x] Deliver role homes, sign-in/out, owner creation of DOs and direct agents, and DO creation of own agents. Add owner product and source management per assumption A3.

**Gate** — Recreate a clean test environment from instructions. Pass TC01–TC03 and TC09. Prove team directory isolation with two DOs.

### P2 — Leads, visits and history · M2, M1

- [x] Seed the default journey. Build scoped list, create, detail and update flows with validation and team uniqueness.
- [x] Add notes, visits, next follow-up, stage changes, issuance and reversal in audited transactions.

**Gate** — Pass TC07–TC08 and TC11–TC14. Check TC06 and TC10 on lead lists. Demonstrate a visit through issuance and reversal without losing history.

### P3 — Targets and live release · M3, M4

- [x] Deliver monthly target editing and scoped dashboards. Count visits now and extend meetings in P4.
- [x] Verify IST calculations and reversal behavior.
- [x] Complete the [live release checklist](RELEASE.md).

**Gate** — Pass all Must-have cases including TC06, TC10, TC19–TC20 and TC23. Record a working live URL and role smoke results. A local build alone leaves this gate open.

## Should-have

### P4 — Meetings and departures · S1, S3

- [x] Implement recipient inbox, status, reasons, outcomes and completed meeting credit.
- [x] Block inactive sessions, retain leads, reassign ownership with history and guard DO departures.

**Gate** — Pass TC04–TC05 and TC17–TC18. Test DO transfer collisions, departure guard and meeting completion retries.

### P5 — Reporting and follow-up · S2

- [x] Add stale indicators and counts, combined filters, metric detail lists and CSV using one scoped query contract.
- [x] Test all four activity resets and excluded terminal leads.

**Gate** — Pass TC21–TC22 and reconcile multi-visit and premium exports against the dashboard.

### P6 — Installed app and deployment rehearsal · S4

- [x] Add manifest, original icons, app shell, shared-device cleanup and Android installation.
- [x] Verify Agent navigation, entry, history, meetings, reports and CSV trigger at 360 px.
- [ ] Verify installed Android logout and downloads, remaining role layouts and README-only deployment on a fresh Vercel account.

**Gate** — Pass TC24, TC26 and TC28. Rerun all Must-have and Should-have cases. Record device and deployment evidence.

## Bonus

### P7 — Offline creation and sync · B1

- [x] Persist pending leads by user, handle retries, conflicts, logout warnings and upgrades.

**Gate** — Pass TC25 and TC27, repeat TC26 and simulate a lost acknowledgement and a duplicate.

### P8 — Stage configuration · B2

- [x] Add owner-only stage administration. Make reports, stale logic and issuance use classifications. Preserve historical labels.

**Gate** — Pass TC15–TC16. Verify renaming a won stage preserves policy counts and old history.

### P9 — Analytics and deployment shortcut · B3–B5

- [x] Implement agreed funnel and ranking rules. Add a deploy button and document remaining provisioning steps.

**Gate** — Compare reports with a hand-counted fixture, verify team isolation, exercise the button in a fresh environment and rerun TC01–TC28.

## Shared completion checks

Run type checks, lint, affected automated tests and production build. Exercise relevant role and mobile flows. Document any new migration, setup step or configuration change. Record actual evidence in [progress](PROGRESS.md). Mark a gate blocked if a required check cannot run.
