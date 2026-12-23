# Setup and release guide for the implementing agent

This is a checklist for future implementation. No runnable commands or live environment exist yet. Create the root README in P1 and keep it sufficient for an operator without access to these planning notes.

## P1 — Reproducible setup

- [ ] Record tested runtime and package manager versions, lockfile, install, development, type check, lint, test and build commands. Verify in a clean checkout.
- [ ] Document environment names, purpose and scope in an example file with placeholders. Separate browser-safe project configuration from server-only administrative credentials. Exclude local secrets from version control.
- [ ] Document creation of an isolated backend, migration order, access policies, public signup settings and repeatable dummy seed procedure.
- [ ] Provide a trusted server-side first-owner command or restricted setup procedure. Create the identity and owner profile, verify login and prevent accidental repeat bootstrap. Never publish passwords.
- [ ] Explain how to create DO-A, DO-B and agents, and how to reproduce [QA fixtures](QA.md).

## P3 — Must-have live release

- [ ] Within authorized deployment scope, verify the intended project and database. Record the previous working version and recovery plan before schema changes.
- [ ] Apply tested migrations and synthetic data. Configure the hosting build, output directory, route fallback, environment scopes and allowed authentication origins. Test direct navigation to a lead.
- [ ] Verify the live HTTPS URL, login for each role, team separation, lead creation, issuance, reversal and logout. Record the URL and test evidence in [progress](PROGRESS.md) without credentials.
- [ ] On failure, stop promotion, restore the previous compatible deployment and use a reviewed database recovery or corrective migration. Recheck access and data integrity.

## P6 — README-only rehearsal

- [ ] Include backend prerequisites and setup, Vercel project import, environment mapping, deploy steps, first-owner setup, seed instructions, Android installation, troubleshooting and verification in the README.
- [ ] Follow only that README from a fresh Vercel account. Record missing steps, correct them and repeat until TC28 passes. Record device and browser for TC24 and TC26.

## P7–P9 — Bonus release checks

- [ ] Test an upgrade with pending offline records before rollout. Keep old queue formats readable during migration.
- [ ] Document what the one-click deploy button provisions and any remaining setup. Verify it works without embedding credentials.
