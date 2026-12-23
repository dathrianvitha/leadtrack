# LeadTrack · local Phase 3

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

Both commands apply migrations 001 through 003 on a new database and refuse to overwrite existing accounts. Keep credentials in a safe place and clear setup passwords from .env after initialization. The local database lives under .local and persists across restarts. There is no public registration or password reset.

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

The month follows IST. Each creation and visit counts once by its timestamp. Policies and actual premium use current issuance time. Reversing issuance removes the original credit. Reissuing credits the new month. Team percentages require all agents to have targets. A zero or missing denominator displays a dash. Meetings currently include logged visits only.

The local server and SQLite file are for local use. Live Vercel and Supabase integration is pending. Do not upload the local database or reuse demo credentials.
