# LeadTrack · local Phase 1

Use only fictional accounts and data. This local build supports sign-in, team management and owner product/source settings. See [progress](docs/PROGRESS.md) for scope.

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

Both commands apply server/001.sql on a new database and refuse to overwrite existing accounts. Keep credentials in a safe place and clear setup passwords from .env after initialization. The local database lives under .local and persists across restarts. There is no public registration or password reset.

## Verification

- `npm.cmd run typecheck` checks strict TypeScript.
- `npm.cmd run lint` checks client, server and tests.
- `npm.cmd test` builds the client, runs HTTP access checks and exercises the built UI in jsdom. Tests use disposable in-memory databases.
- For manual review, sign in as each role. Verify directory scope, create an agent as a DO, sign in as that agent and confirm no administration form appears.

## Technical boundary

The loopback Node server uses SQLite, salted scrypt hashes, HTTP-only same-site session cookies and server-side role checks. Sessions expire after eight hours. The build uses esbuild-wasm. No remote service or provider keys are needed. This local implementation differs from the proposed Vite and Supabase stack. Before live use, decide on hosted persistence and authentication, plan migrations, enforce HTTPS with secure cookies, add login throttling and repeat access tests. Do not expose this local server publicly.
