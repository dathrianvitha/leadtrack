# LeadTrack coding agent guide

This repository starts as a specification. Documentation alone does not authorize installation, implementation, cloud changes or deployment. Follow the current user's scope.

## Start a session

1. Read [PRD](PRD.md) and the current user instructions. The [original brief](brief.pdf) governs project priorities. Flag discrepancies before changing scope.
2. Read [progress](docs/PROGRESS.md) and inspect existing files and local changes. Preserve unrelated work. Pick the earliest unfinished authorized phase in the [plan](docs/PHASES.md).
3. Check [decisions](docs/DECISIONS.md) for unresolved business rules. Read the relevant [engineering contracts](docs/ENGINEERING.md), [screen flows](docs/UX.md) and [tests](docs/QA.md). Use the [release guide](docs/RELEASE.md) for setup and deployment.
4. Implement a small end-to-end slice with tests. Add schema, enforcement, UI and verification together. Do not introduce later-tier features early. Complete Must-have before Should-have and Should-have before Bonus.

## Working agreements

- Use React with strict TypeScript. Keep dummy data only, omit LIC branding and respect PRD exclusions.
- Enforce scope server-side for every read and write, including reports, exports and sync. Keep privileged keys out of client code, logs, fixtures and version control.
- Use versioned migrations. Never reset a shared database for tests. Keep credentials and private deployment details out of handoffs.
- Use actual repository scripts and the lockfile. Document new commands as they become available. Do not report unrun tests as passing.
- Before ending a session, update progress with changes, checks, failures, decisions and the next concrete step. Stop at the requested phase boundary. If blocked, complete independent work within scope and record the blocker.

## Example instruction for a future implementation session

> Read AGENTS.md and docs/PROGRESS.md. Implement only P1 from docs/PHASES.md locally. Use the documented proposals where reversible. Report any setup permissions needed. Run the P1 checks, record evidence and stop before P2. Do not deploy.
