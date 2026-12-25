# LeadTrack interview practice · Telugu + English

ప్రతి answerని 30 secondsలో చెప్పండి. మొదట user problem, తర్వాత codeలో decision, చివరగా ఒక failure caseతో proof చెప్పండి. మీకు స్వయంగా explain చేయగలిగే work మాత్రమే claim చేయండి.

## Project introduction

“LeadTrack helps agents track prospects and follow-ups. A Development Officer manages a team, while the Master Admin oversees the organization. The React interface calls a TypeScript API. We use SQLite locally and Supabase Postgres on Vercel deployments. Each backend checks access before returning or changing data.”

Draw this flow from memory. React → API → authenticated user → permission check → database → response. Local development uses Node and SQLite. Vercel hosts the frontend and API, Supabase hosts Auth and Postgres.

## P1 · Login and teams

**How are authentication and authorization different?** Loginతో ఎవరో తెలుస్తుంది. Authorizationతో ఏ data చూడొచ్చో నిర్ణయిస్తాం. “Even with a valid session, DO B cannot open DO A’s leads. The server derives team scope from the signed-in profile.”

**Follow-up** — Browserలో role మార్చితే? The server uses its own session or verified identity. Show the session lookup in backend/server/http.ts and the auth.uid() lookup in the SQL function.

## P2 · Leads and history

**What happens if two people edit the same lead?** “Each save includes the revision the user opened. If someone saved first, the older edit gets a conflict and the user must reopen the lead.” Revision 2 save అయ్యాక revision 1తో overwrite చేయలేరు.

**Why allow the same mobile across teams?** Duplicate rule teamకి limited. The database enforces uniqueness on team and mobile together. Try one number twice in team A and once in team B.

## P3 · Dashboards and release

**How do you avoid incorrect monthly totals?** “The report includes the start of the IST month and excludes the start of the next month. Premium is stored in paise. Reversing an issued policy removes its current issuance credit.” Jan 31 18:30 UTC అంటే Feb 1 midnight IST. Februaryలో మాత్రమే count అవుతుంది.

**Where are secrets stored?** Hosting environmentలో privileged credentials ఉంటాయి. Browser bundleలో ఉండవు. Explain how backend/api/handler.ts checks the caller before privileged account creation.

## P4 · Meetings and departures · local implementation

### Demo sequence

1. Agent → Meetings → choose a lead, one recipient and a future IST time. DOని select చేస్తే Master Admin inboxలో ఆ request కనిపించకూడదు.
2. Recipient → Meetings → Reschedule with a new time and reason. Agent → Refresh meetings. Check time, status and reason. Send a separate request to practice decline.
3. Once the time arrives, enter an outcome and complete. Compare the same agent’s dashboard before and after. Repeat the completion through the automated test.
4. In disposable local data, keep an agent signed in. DO → Team → Manage member → Deactivate. Retry a protected read as the agent. Reassign to a teammate and compare history.
5. Master Admin → Team → Move agent and leads. Try a destination with a duplicate mobile. Confirm the old team still owns the records. Move all reports before deactivating their DO.

### Questions to rehearse

**Why store a meeting separately from a lead?** “A lead can have several meetings. Each has its own requester, recipient, time, decision and outcome.” Lead stage ఒకటే ఉన్నా meetings వేర్వేరుగా track అవుతాయి.

**Can the owner accept a DO’s request?** No. Only the chosen recipient can respond. The agent can read the result. The backend checks both ownership and recipient, even for a direct API call. General lead history never stores private meeting reasons or outcomes.

**How do you prevent double counting?** “Completion changes one accepted or rescheduled row to Completed. A retry gets a conflict. The dashboard counts rows by completion time plus visit events.” PostgreSQL locks the meeting row during the decision. Local operations run synchronously in one Node process. Two separate requests are separate rows. Request deduplication is a different problem.

**What if the agent is already logged in?** “SQLite removes sessions during deactivation. The hosted database checks the active flag on each application request, so an existing token cannot access app data.” Screenలో ముందే కనిపించిన dataని remotely erase చేయలేం. The next protected request is denied.

**How do transfers protect history?** “We keep the lead ID, append a transfer event, change ownership and increment the revision. The database commits these changes together. A duplicate mobile rolls everything back.” Old DO access ends when the team changes. Moving an agent and reassigning their leads are different operations.

**What trade-off did you make?** Team changes take an exclusive lock on the hosted users table to coordinate with app requests. ఇది చిన్న demoకి simple. At higher traffic, measure contention and evaluate narrower locks with concurrent transfer tests.

**What did testing teach you?** A rejected duplicate insert can consume a PostgreSQL sequence number. A test assumed the next ID would be consecutive. Selecting the fixture by its agent fixed that assumption.

**Code walkthrough** — frontend/src/Workflow.tsx → backend/server/http.ts → backend/server/workflow.ts → backend/server/dashboard.ts. For hosted behavior follow backend/api/handler.ts → backend/supabase/migrations/003_workflow.sql. Show TC04–05 and TC17–18 in tests/app.ts, PostgreSQL checks in tests/cloud.ts and the UI flow in tests/ui.ts.

## P5 · Reporting · local implementation

**How do you keep dashboards and exports consistent?** “Both database queries select activities for the signed-in role. The server applies one set of filters before calculating totals, slicing pages or generating the full CSV.” ఒక leadకి రెండు visits ఉంటే రెండు rows రావాలి. Compare all page IDs with the CSV. For premium compare the sum in paise, then display rupees.

**What resets inactivity?** Creation starts the clock. Stage changes, notes, visits and follow-up edits reset it. Future appointment dates do not count as activity. 14 రోజులు పూర్తయితే open lead stale అవుతుంది. Lost and issued leads stay out.

**What would you improve at scale?** The API currently receives the scoped month and stale rows before paging. Push filters and paging into indexed database queries and stream large exports. Concurrent edits can change later exports because each download rechecks live data.

**Demo** — Dashboard → Filter reports → choose agent and area → select Meetings held → compare the count with CSV rows excluding the header. Show a second team's login to explain access boundaries.

## Future phases · design practice only

| Phase | Interview question | Suggested answer |
| --- | --- | --- |
| P6 PWA | Does installation prove offline support? | Android install already worked. Offline writes require separate storage and retry handling. I would also check 360 px layouts, logout cleanup and setup from scratch. |
| P7 Offline sync | What if the server saved a lead but the response was lost? | ప్రతి pending creationకి stable ID ఉంచుతాను. Retrying the same ID should return the original result. Test a dropped acknowledgement and a separate duplicate mobile. |
| P8 Stages | How would you rename a won stage safely? | Stable stage ID and classificationతో reports calculate చేస్తాను. Preserve historical labels and compare issued totals before and after renaming. |
| P9 Analytics | How would you validate a funnel? | First agree on cohort, time window and repeat transitions. Hand-count a small dataset, then compare role-scoped results and rehearse a fresh deployment. |

## Mock interview

Without opening the code, answer in English for one minute. “Agent A booked a meeting with DO A. The meeting was completed twice by mistake. Then A left and the lead went to B. Who sees what and how many credits remain?”

Self-check — One completion credit before departure. B receives the lead with its original activity history, without inheriting A’s meeting credit. The inactive agent is excluded from active dashboard totals. Private meeting details stay out of the general timeline. Explain that historical reporting after departure is a provisional business decision.

## Phase 6 · Installed app and shared devices

**What can the app do offline?** “A service worker keeps a versioned copy of the public interface. The API requires a connection.” Offlineలో పాత customer records చూపించం. Pending lead creation and sync belong to Phase 7.

**How do you prevent data leaking after logout?** “We unmount the workspace, stop outstanding CSV exports, tell other tabs about session changes and recheck identity after a history restore. If the server cannot confirm logout, the app shows a lock and retry screen.” Browser download చేసిన CSV phoneలో ఉంటుంది. Shared devicesలో ఈ limitationని explain చేయాలి.

**How do you validate a release?** “I check the manifest, icon dimensions, cache boundaries and mobile controls, then compare results on an installed Android app. A fresh account deployment is a separate acceptance check.”

## P7 · Offline creation

**Why use an operation ID when mobile numbers are already unique?** A mobile identifies a possible duplicate within a team. An operation ID identifies one submission. After a dropped response, a receipt for the same authenticated creator and operation returns the original ID. A different submission with that mobile still needs review.

**What happens if the app closes?** IndexedDB commits before showing Pending sync. On the next authenticated launch, the queue retries. The lead, history and receipt commit together on the server. Network delivery may repeat while the database effect happens once.

**What is the security boundary?** Account filtering separates the UI. The server checks active identity and role for each submission. Local storage is accessible to the browser profile, so demo data and a trusted device are essential.

## P8 · Why keep a stable stage key?

Renaming changes the display label. History stores the original event description, while policy and stale calculations use classifications. Used stages can be retired without losing historical references.

## P9 · Why can funnel counts differ from policy rankings?

The funnel groups by creation month and counts a lead once per stage reached, even after a reversal. Rankings use the effective issue month. Two agents with equal counts share a rank, so counts 4, 4, 2 produce ranks 1, 1, 3. Permissions are applied before ranking.
