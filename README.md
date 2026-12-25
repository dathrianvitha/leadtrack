# LeadTrack

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdathrianvitha%2Fleadtrack&env=SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,SUPABASE_SECRET_KEY&envDescription=Use%20a%20separate%20Supabase%20project%20configured%20using%20the%20README)

The button starts a Vercel project import from the GitHub default branch. Confirm it contains migrations 005–007 before testing the bonus features. Provide your own Supabase project, migrations, server environment variables and initial administrator as described below. Use a separate project for rehearsals.

## Repository layout

- frontend/ contains React, CSS, index.html, PWA assets and the build script.
- backend/ contains the local SQLite server, Vercel handler implementation and Supabase migrations.
- api/handler.ts forwards the existing Vercel route to backend/api/handler.ts.
- Run npm commands from the project root. Tests, docs, package files and deployment config are shared. Generated assets go to dist/. Keep .env and .local/ private at the root.

Use only fictional accounts and data. The local build supports sign-in, teams, catalog management, leads, meetings, targets and filtered reports. See [progress](docs/PROGRESS.md) for scope.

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

Both commands apply migrations 001 through 006 on a new database and refuse to overwrite existing accounts. Keep credentials in a safe place and clear setup passwords from .env after initialization. The local database lives under .local and persists across restarts. There is no public registration or password reset.

## Verification

- `npm.cmd run typecheck` checks strict TypeScript.
- `npm.cmd run lint` checks client, server and tests.
- `npm.cmd test` builds the client, runs HTTP access checks and exercises the built UI in jsdom. Tests use disposable in-memory databases.
- For manual review, sign in as each role. Verify directory scope, create an agent as a DO, sign in as that agent and confirm no administration form appears.

## Technical boundary

The loopback Node server uses SQLite, salted scrypt hashes, HTTP-only same-site session cookies and server-side role checks. Sessions expire after eight hours. The build uses esbuild-wasm. No remote service or provider keys are needed. The hosted build uses Vercel and Supabase. Do not expose this local server publicly.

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

For a fresh deployment use a new Supabase project, a fresh Vercel account with repository access and fictional test identities. Do not replay migrations on the existing live database. In Supabase use SQL Editor to run each complete migration file as a separate query. Stop on errors.

1. Use an empty Supabase project. Disable public signups in Auth. Run [001](backend/supabase/migrations/001_leadtrack.sql) once, then [002](backend/supabase/migrations/002_profile_metadata.sql) in SQL Editor. For existing installations of 001, apply only 002 to handle delayed Auth metadata. For the current release also apply [003](backend/supabase/migrations/003_workflow.sql), [004](backend/supabase/migrations/004_reports.sql), [005](backend/supabase/migrations/005_sync.sql), [006](backend/supabase/migrations/006_stages.sql) and [007](backend/supabase/migrations/007_analytics.sql) in order, skipping previously applied migrations. Leave the leadtrack schema private. The authenticated RPC uses auth.uid() to scope operations. No local users or data are copied.
2. In Auth create one confirmed email/password user with a strong unique password. Verify the user ID. Replace the placeholder below with that UUID in SQL Editor. Expect one inserted row. Only one owner is allowed.

~~~sql
insert into leadtrack.users(identity_id,name,email,role)
select id,'Workspace owner',email,'owner' from auth.users
where id='REPLACE_WITH_CONFIRMED_USER_UUID'::uuid and email_confirmed_at is not null;
~~~

3. In Vercel choose Add New → Project, import the GitHub repository and keep the root directory at the repository root. Confirm vercel.json is present. In the Vercel project use repository root, Other preset, Node 24, npm run build and dist. Remove conflicting overrides. Set Production variables SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY from the same Supabase project. Mark the last value Sensitive and never commit it. The secret is used only for server-side Auth provisioning. Keep untrusted previews separate from production credentials.
4. Deploy the current main commit after setting variables. Verify the root loads and GET /api/home without cookies returns 401. A 503 indicates missing configuration or an unavailable service. Sign in as owner and create dummy DO and agent accounts through Team. Test separate scopes, issuance, reversal and targets on the live URL.
5. The hosted cookie expires with the Supabase access token. Sign in again after expiry. Signing out clears the browser cookie. Never use local demo passwords online.


### Fresh deployment checks (TC28)

- Copy the project URL into SUPABASE_URL. Use the matching project’s publishable key for SUPABASE_PUBLISHABLE_KEY and server secret for SUPABASE_SECRET_KEY. Set these in the hosting environment before building. Redeploy after changes. Never put private keys in the frontend. The Vercel build uses the root package lock, frontend/build.mjs and the root api/handler.ts entry. Do not select frontend/ as the project root.
- On the new HTTPS address, sign in as the confirmed owner. Open Team → Add team member. Create DO-A and DO-B with distinct fictional emails and strong unique passwords, then create A1 and A2 reporting to DO-A and B1 reporting to DO-B. Use More for Products and Sources. Add one of each. Hosted profiles are provisioned from trusted account metadata. Local seed commands only affect SQLite.
- As DO-A set current-month targets for A1. As A1 create a fictional lead, record a visit, set a follow-up and request a DO meeting. Confirm DO-A can accept it and DO-B cannot see it. Check a filtered dashboard detail against its CSV. Verify sign-out and subsequent login. Record the deployment version, device, browser and results without credentials.
- If login fails check the confirmed identity and matching owner profile. If Team creation fails check the secret and provisioning triggers. For missing dashboard results check migrations 003 and 004. For a 404 check the root path, rewrite and output directory. For a 503 check all three environment variables and redeploy. Roll back the Vercel release if necessary, keeping the database intact.

### Android installation and shared-phone checks (TC24 and TC26)

1. Open the deployed HTTPS address in Android Chrome. Use the browser menu’s install option and confirm installation. Launch from the home screen. Check for full-screen launch without an address bar. If installation is missing, check the installed app list, HTTPS, manifest and all icon URLs. The laptop loopback address is not a mobile deployment.
2. At 360 px check navigation, lead entry, visit history, dashboard filters, meeting decisions and CSV download. Inspect the downloaded file on the phone. On a shared device use only fictional exports. Sign-out cannot remove downloads saved outside the browser.
3. Open the same test account in two tabs. Sign out in one and check that neither tab, Back nor reopening the app shows previous lead data. Sign in as an unrelated agent and repeat. If disconnected during sign-out, reconnect and select Finish sign out before handing over the phone. Keep browser storage enabled for the pending lock and tab notifications.
4. Only public shell assets are cached. Reopen online after a release and close old tabs to allow the new worker to activate. Offline lead entry and synchronization are outside Phase 6.

## Phase 7 · Offline lead entry

Apply migration 005 once after 004 and before publishing this client. SQLite applies 005 when the server starts. No extra environment variables. All new Agent submissions use the same receipt path, including online submissions.

1. Sign in online as an Agent, open Leads, disconnect and add a fictional lead. Wait for Pending sync before leaving. Only new Agent leads support offline entry. A cold start requires a connection to verify identity.
2. Reconnect with the app open or reopen online. Sync runs at startup, on focus, on reconnect, manually and periodically. Check one matching lead. An expired session requires signing back into the same account.
3. Reuse the same mobile in the team. Review Needs attention and correct the entry or explicitly discard it. Signing out warns and retains unfinished entries for that account.
4. Use a trusted device with dummy data. IndexedDB is local browser storage, not encrypted per user. Clearing site data, private browsing cleanup or storage eviction can lose unsynced entries. Never reset a database or reuse a test origin with pending leads.

After npm run build, optionally set CHROME_PATH to an installed Chrome executable and run node tests/offline.mjs. It launches an isolated temporary Chrome profile against in-memory SQLite. It simulates connectivity signals, a dropped response and a shell revision change. Test real device connectivity separately.
