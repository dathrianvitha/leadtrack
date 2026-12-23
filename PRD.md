# LeadTrack product requirements

**Source** — [Bluconn Internship Program, Round 2 project brief](brief.pdf), pages 1–3

## Product goal

Give LIC agents a phone-friendly way to record prospects, visits and follow-ups, then track how those leads turn into issued policies. Development Officers (DOs) need to compare each agent's monthly results with targets and identify leads that need attention. The owner oversees all teams.

Deliver a live website. Finish each priority level before starting the next. The first release must support the complete lead-to-policy workflow with team isolation. Phone installation comes in the second level and offline entry in the third.

Use **dummy data only** and omit the LIC logo. Separate native Android and iPhone apps are unnecessary. Premium calculation, payments, LIC system integration, SMS and WhatsApp are out of scope.

## Users and permissions

Capabilities below become available at the priority specified in the requirements. Enforce permissions in the database or server, including direct requests.

| Role | Data scope | Responsibilities |
| --- | --- | --- |
| Master Admin (owner) | All teams and data, including agents reporting directly to the owner | Manage DOs, agents, products, lead sources and stages. Receive meeting requests. Stage customization is a bonus. |
| Admin (DO) | Own agents and their data only | Add and deactivate agents, set monthly targets, review progress and handle meeting requests. |
| Agent | Own leads and progress only | Add and update leads, log visits, schedule follow-ups, request meetings and review results, mainly on a phone. |

## Must-have

### M1. Sign-in and team isolation

- Provide role-based login with no public registration. Show the correct home screen after login. A wrong password produces a generic error and grants no access.
- The owner can create DOs. A DO can create an agent who can sign in and belongs to that DO's team.
- Restrict lists, dashboards, individual records, URLs and API actions to the user's scope. Agents cannot access another agent's leads, even within the same team, or use admin pages or actions. The owner can see every team.

### M2. Lead records and history

| Group | Fields |
| --- | --- |
| Customer | Name, mobile, area, occupation |
| Opportunity | Source, product interest, expected annual premium |
| Activity | Stage, notes, next follow-up date |
| Policy | Actual annual premium, entered when the policy is issued |

Show a field-specific error for a missing name or invalid mobile. Block duplicate mobile numbers within a DO's team without revealing another agent's notes. Agents can log visits and update follow-ups.

Save new leads in the first stage. The default journey is **New → Contacted → Met → Canvassing → DO Meeting → Proposal Submitted → Policy Issued or Lost**.

Record the previous stage, new stage, user and time for every stage change, including reversals. Moving a policy back from Policy Issued must reduce the issued count and remove its actual premium from the corresponding totals.

### M3. Monthly targets and progress

DOs set four monthly targets per agent. Show targets alongside actual results within each user's permitted scope. Use India Standard Time (IST) for month boundaries.

| Metric | What counts toward the actual result |
| --- | --- |
| Leads added | Leads created during the month |
| Meetings held | Logged agent visits plus completed DO meetings once meeting management is available |
| Policies issued | Policies issued during the month, adjusted for reversals |
| Premium | Actual annual premium on issued policies. Exclude expected premium. |

One issued policy against a target of four must show **25%**. With no data, show an empty state without errors or invalid numbers.

### M4. Live deployment and engineering requirements

- Deploy a working website. Use React and TypeScript with strict mode enabled.
- Create database tables and seed data through a script or migration. Document how to create the first Master Admin.
- Keep secret keys out of browser code and the repository. Enforce access rules on the server or in the database, for example with row-level security.
- The brief suggests Supabase (Postgres and Auth) and Vercel. The Should-have deployment test specifically uses Vercel.

## Should-have

### S1. Meeting requests

An agent selects their DO or the Master Admin for a lead meeting. Only the chosen recipient receives the request. They can accept, reschedule or decline it and record the outcome after the meeting. Show the agent the updated status and the reason for a reschedule or decline. Count completed DO meetings toward meetings held.

### S2. Stale leads and reporting

- Flag open leads on the dashboard after 14 days without a stage change, note, visit or follow-up update. Any of these activities resets the clock. Issued and lost leads are never stale.
- Allow combined filters for date, DO, agent, stage, product, source and area within the user's data scope.
- Selecting a dashboard number opens its matching leads. Preserve the filters and permissions in the CSV export. The dashboard, detail list and export must reconcile.

### S3. Departures and reassignment

Deactivating an agent blocks access immediately, including open sessions. Retain their leads and preserve history when reassigning them. Before deactivating a DO, move all their agents to another DO.

### S4. Phone installation and repeatable deployment

Make the site an installable Progressive Web App (PWA) usable at 360 px wide. On Android, the installed app opens full screen. iPhone installation is optional. Clear cached lead data on logout from a shared phone. A new operator must be able to deploy a working app from a fresh Vercel account using only the README.

## Bonus

- **B1. Offline lead entry.** Save new leads on the phone while offline. Sync each exactly once after reconnecting, even across app restarts. Show duplicates to the agent during sync. Warn before logout if leads remain unsynced. Deliver new versions without losing pending leads.
- **B2. Configurable stages.** Let the Master Admin add, rename, reorder and deactivate stages and classify each as open, won or lost. Reflect changes on the web and installed PWA. Block deletion of any stage in use.
- **B3. Conversion funnel.** Show how leads progress through stages.
- **B4. Agent ranking.** Provide a ranking of agents within the viewer's permitted scope.
- **B5. One-click deployment.** Provide a deploy button.

## Acceptance checks

Use the brief's test setup with agents A1 and A2 under DO-A and B1 under DO-B. Each test keeps its original priority. The IST rule applies to all monthly calculations even though the boundary test is Should-have.

| Priority | Tests | Expected result |
| --- | --- | --- |
| Must-have | TC01–TC03 | Correct role home, generic failed login and successful login for a new DO-A agent. |
| Must-have | TC06–TC10 | DO-A cannot see B1 in lists, dashboards or by URL. A1 cannot fetch A2 or B1 leads by API or use admin features. The owner sees both teams. |
| Must-have | TC11–TC14 | Valid leads start in the first stage. Invalid fields and team duplicates are blocked safely. History records both stages, actor and time. |
| Must-have | TC19–TC20, TC23 | One of four shows 25%. Reversing issuance lowers actuals. Empty dashboards render cleanly. |
| Should-have | TC04–TC05 | A1 loses active access on deactivation. Leads remain available for reassignment to A2 with history intact. |
| Should-have | TC17–TC18 | Only the selected recipient receives A1's request. A1 sees the status and reason after rescheduling or decline. |
| Should-have | TC21–TC22 | Combined filters reconcile across totals, details and CSV. Activity either side of midnight at month-end falls in the correct IST month. |
| Should-have | TC24, TC26, TC28 | Android launches full screen, logout clears cached leads and README-only deployment succeeds on a fresh Vercel account. |
| Bonus | TC15–TC16 | Added or reordered stages appear in both clients. In-use stages cannot be deleted. |
| Bonus | TC25, TC27 | An offline lead syncs once after reconnection and reopening. Updates preserve pending leads. |

## Assumptions to validate

- For a new lead with no subsequent activity, the 14-day clock starts at creation.
- The owner's directly managed agents form a single team for mobile duplicate checks.
- Product and source management are part of initial owner setup. The brief names these responsibilities without assigning a separate priority.

## Open questions

1. Which fields beyond name and mobile are required at creation? Which mobile formats are valid and how should country codes be normalized for duplicate checks?
2. Which stage transitions are allowed, and which month receives credit if a policy is reversed and reissued in a later month?
3. After reassignment, who keeps credit for earlier visits, leads and policies? Who may perform cross-team transfers?
4. Do completed Master Admin meetings count toward meetings held? How should the detail list and CSV represent multiple meetings for one lead?
5. What should happen if an agent confirms logout with unsynced leads or encounters a duplicate during sync?
6. Which conversion formula, reporting period, ranking metric and tie rules should the bonus reports use?
