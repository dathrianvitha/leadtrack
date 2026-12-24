# LeadTrack

## Repository layout

- frontend/ contains React, CSS, index.html, PWA assets and the build script.
- backend/ contains the local SQLite server, Vercel handler implementation and Supabase migrations.
- api/handler.ts forwards the existing Vercel route to backend/api/handler.ts.
- Run npm commands from the project root. Tests, docs, package files and deployment config are shared. Generated assets go to dist/. Keep .env and .local/ private at the root.

Use only fictional accounts and data. This local build supports sign-in, team management owner product/source settings and lead management. See [progress](docs/PROGRESS.md) for scope.

## Start on Windows

Use Node 24.19 and npm 11.17 from the project root in PowerShell. For a fresh checkout, run `npm.cmd ci --ignore-scripts`. This workspace already has the project dependencies installed.

1. Run `Copy-Item .env.example .env` once if .env does not exist. Keep this file private.
2. Choose **one** initialization mode below. Set the indicated values in .env without spaces around the equals sign. Use a unique local password of 12–128 characters.
3. Run `npm.cmd run build` then `npm.cmd start`. Open [LeadTrack](http://127.0.0.1:4173). Use the numerical loopback address. If you change PORT in .env, change the URL too.
4. Stop with Ctrl+C. Rebuild after frontend changes and restart after server edits. Subsequent starts need no initialization.

### Demo teams

Set DEMO_PASSWORD and run `npm.cmd run seed`. Sign in with that password and any of these emails ending in @example.test.

| Role | Email prefixes |
| --- | --- |
| Master Admin | owner |
| Development Officers | do-a, do-b |
| Agents | a1 and a2 report to do-a, b1 reports to do-b |

### First owner without demo accounts

Set OWNER_EMAIL to a fictional email and OWNER_PASSWORD to a local password. Run `npm.cmd run owner`. Sign in as that owner, create two Development Officers in Team, then create agents using Reports to. A DO can add agents only to their own team. Use Products and Sources to manage catalog entries.

Both commands apply migrations 001 through 004 on a new database and refuse to overwrite existing accounts. Keep credentials in a safe place and clear setup passwords from .env after initialization. The local database lives under .local and persists across restarts. There is no public registration or password reset.

## Verification

- `npm.cmd run typecheck` checks strict TypeScript.
- `npm.cmd run lint` checks client, server and tests.
- `npm.cmd test` builds the client, runs HTTP access checks and exercises the built UI in jsdom. Tests use disposable in-memory databases.
- For manual review, sign in as each role. Verify directory scope, create an agent as a DO, sign in as that agent and confirm no administration form appears.

## Technical boundary

The loopback Node server uses SQLite, salted scrypt hashes, HTTP-only same-site session cookies and server-side role checks. Sessions expire after eight hours. The build uses esbuild-wasm. No remote service or provider keys are needed. This local implementation differs from the proposed Vite and Supabase stack. Before live use, decide on hosted persistence and authentication, plan migrations, enforce HTTPS with secure cookies, add login throttling and repeat access tests. Do not expose this local server publicly.

## Phase 2 walkthrough

For an existing workspace rebuild and restart. Startup applies migration 002 once and preserves users. Do not rerun setup. Agents open directly on the lead list. DOs use Leads to review their own team. Owners can use Leads across teams and select an agent when adding a lead.

1. As A1 add a fictional customer with a ten-digit mobile. Set a follow-up date, enter a note and check Log a visit now. Save and inspect the timeline.
2. Select Policy Issued, enter actual annual premium in rupees and save. Return to Proposal Submitted and save again. Check that the issuance and its original amount remain in history.
3. Try the same mobile as A2. Expect a duplicate warning without A1 details. Verify DO-B cannot see the record.

The API uses GET and POST on /api/leads and /api/leads/{id}. Edits submit the full form and revision. Send monetary input as decimal rupee strings. Stored and returned amounts use integer paise. Follow-ups use calendar dates and timeline events display IST. DO access is read-only. No real customer data.

## Monthly dashboard

Rebuild and restart the local server after upgrading. The database upgrades automatically. Use Dashboard in any role. As a DO or owner, choose a month and agent, then Set targets or Edit targets. Counts are nonnegative whole numbers. Enter premium in rupees with up to two decimal places. Agents can only read their own progress.

The month follows IST. Each creation and visit counts once by its timestamp. Policies and actual premium use current issuance time. Reversing issuance removes the original credit. Reissuing credits the new month. Team percentages require all agents to have targets. A zero or missing denominator displays a dash. Meetings include visits and completed requests.

The local server and SQLite file are for local use. Vercel uses the separate cloud entry point below. Do not upload the local database or reuse demo credentials.

## Vercel and Supabase

1. Use an empty Supabase project. Disable public signups in Auth. Run [001](backend/supabase/migrations/001_leadtrack.sql) once, then [002](backend/supabase/migrations/002_profile_metadata.sql) in SQL Editor. For existing installations of 001, apply only 002 to handle delayed Auth metadata. For the current release also apply [003](backend/supabase/migrations/003_workflow.sql) and [004](backend/supabase/migrations/004_reports.sql) in order, skipping previously applied migrations. Leave the leadtrack schema private. The authenticated RPC uses auth.uid() to scope operations. No local users or data are copied.
2. In Auth create one confirmed email/password user with a strong unique password. Verify the user ID. Replace the placeholder below with that UUID in SQL Editor. Expect one inserted row. Only one owner is allowed.

~~~sql
insert into leadtrack.users(identity_id,name,email,role)
select id,'Workspace owner',email,'owner' from auth.users
where id='REPLACE_WITH_CONFIRMED_USER_UUID'::uuid and email_confirmed_at is not null;
~~~

3. In the Vercel project use repository root, Other preset, Node 24, npm run build and dist. Remove conflicting overrides. Set Production variables SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY from the same Supabase project. Mark the last value Sensitive and never commit it. The secret is used only for server-side Auth provisioning. Keep untrusted previews separate from production credentials.
4. Deploy the current main commit after setting variables. Verify the root loads and GET /api/home without cookies returns 401. A 503 indicates missing configuration or an unavailable service. Sign in as owner and create dummy DO and agent accounts through Team. Test separate scopes, issuance, reversal and targets on the live URL.
5. The hosted cookie expires with the Supabase access token. Sign in again after expiry. Signing out clears the browser cookie. Never use local demo passwords online.
