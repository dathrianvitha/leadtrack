# Implementation handoff

**Current state** — P3 dashboard verified locally. Live release pending. See [setup](../README.md).

| Phase | Priority | Status | Gate evidence |
| --- | --- | --- | --- |
| P1 Foundation | Must-have | Verified | TC01–03, TC09, directory isolation and setup checks passed |
| P2 Leads | Must-have | Verified | TC07–08, TC11–14 and lead lists for TC06/10 passed |
| P3 Targets and release | Must-have | Blocked | Local checks passed. Vercel + Supabase release pending. |
| P4 Meetings and departures | Should-have | Not started | — |
| P5 Reporting | Should-have | Not started | — |
| P6 Installation | Should-have | Not started | — |
| P7 Offline | Bonus | Not started | — |
| P8 Stages | Bonus | Not started | — |
| P9 Analytics and deployment | Bonus | Not started | — |

Use Not started, In progress, Blocked or Verified. Mark Verified only after the [phase gate](PHASES.md) passes. Update the current state and append a session entry below.

## Session entry template

- Date, phase and scope
- Completed tasks and files changed
- Commands run, results, test IDs and manual evidence
- Skipped checks, failures and reproduction steps
- Decision IDs resolved or pending
- Next action and blocker, if any


## 2026-12-23 · P1 local implementation

- Added React role homes, provisioning, team and catalog management, Node API, database migration, setup scripts, tests and README.
- npm run typecheck, npm run lint, npm run build and npm test passed. HTTP and jsdom suites verified login, logout, generic errors, DO provisioning, restricted access and two-team isolation. Fixed rapid account switching after logout and reran tests.
- Separately verified first owner and demo initialization in clean temporary directories, repeat setup refusal and serving built assets. Physical phone and visual browser review remain untested.
- A2 and A3 applied locally. SQLite manager IDs group direct agents. Native esbuild failed to launch, so the build uses esbuild-wasm. Local SQLite and Node sessions replace proposed Supabase services for this phase. Revisit hosting and data migration before P3.
- Next authorized work would be P2. Review Q1 and Q2 before storing lead records. No deployment or persistent owner created.

## P2 local implementation

- Added server/002.sql, scoped lead operations, React list, editor and history. Updated HTTP, UI tests and README. Phase 1 baseline passed.
- TypeScript, ESLint and npm test including build passed. TC07–08, TC11–14 and TC06/10 list checks passed. Verified visit, note, follow-up, issuance, reversal, retained premium history and stale edit rejection. Disposable P1 database upgraded twice without account loss or duplicate stages.
- Q1 and Q2 provisional rules applied for mobile normalization, required fields and free stage movement. Monthly attribution remains in P3. DOs review leads, agents edit own leads and owners can edit all.
- jsdom covered sign-in, visit, creation, issuance and list navigation. Physical device and visual browser checks remain untested. Next phase is monthly targets and release planning. No deployment.

## P3 local dashboard

- Added migration 003, dashboard and target endpoints, role-specific UI and tests. Q2 and Q7 provisional rules applied. Missing targets suppress team percentages until complete.
- Baseline passed. Fixed test fixture order for agent creation and month-boundary visits. Final tsc, ESLint and npm test including build passed. Covered TC06, TC10, TC19, TC20, TC23, IST boundaries, zero targets and unauthorized writes. Local port 4173 returned HTTP 200 for all three dashboard roles. UI tested with jsdom.
- User selected Vercel and Supabase. No cloud project access configured. Confirm destinations and authorized access, implement hosted database and authentication with server-side policies, verify clean setup and complete release checklist before P4. No live deployment or repository push.

## P3 cloud preparation

- Found STATIC_BUILD_NO_OUT_DIR in the Vercel deployment of 21b0562. Configured dist and added index.html. Added a Vercel API using Supabase Auth and a private PostgreSQL schema with an authenticated RPC.
- Local typecheck, lint and npm test passed, including disposable PostgreSQL with simulated Auth identities. Cloud secrets, live migration, owner provisioning and end-to-end hosted verification remain to be confirmed. See README for setup.
