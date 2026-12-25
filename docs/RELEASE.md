# Setup and release guide for the implementing agent

Use the root README for setup and docs/PROGRESS.md for release evidence.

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

- [x] Include backend prerequisites and setup, Vercel project import, environment mapping, deploy steps, first-owner setup, seed instructions, Android installation, troubleshooting and verification in the README.
- [ ] Follow only that README from a fresh Vercel account. Record missing steps, correct them and repeat until TC28 passes. Record device and browser for TC24 and TC26.

## P7–P9 — Bonus release checks

- [ ] Test an upgrade with pending offline records before rollout. Keep old queue formats readable during migration.
- [ ] Document what the one-click deploy button provisions and any remaining setup. Verify it works without embedding credentials.

## P4 release checklist

- Local startup applies backend/server/004.sql after version 3. No new environment variables.
- For a hosted release, back up the database and confirm migrations 001 and 002 are present. Review backend/supabase/migrations/003_workflow.sql. Apply 003 once before deploying the matching Vercel build. Do not rerun earlier migrations or reset shared data.
- Use disposable accounts in an isolated environment. Check agent → DO and agent → owner inbox isolation, completion retry and dashboard totals. Test deactivation with an open session and new login, then check reassignment, collision rollback and old DO access. Check the same flows at 360 px. Avoid deactivating production accounts for verification.
- The hosted active flag blocks application access through the RPC. Supabase identity deletion is unnecessary. Keep the active check in place if rolling back the frontend.

## P5 reporting

- Local SQLite needs no schema change. Restart the backend with the matching build. Existing P4-only servers lack POST /api/reports.
- After verifying 003 and recovery readiness, apply backend/supabase/migrations/004_reports.sql once before deploying the matching app. This adds the authenticated leadtrack_report RPC. No additional keys. Verify TC21–22 with different teams, a disabled account and mobile CSV downloads. Compare stale rows by last activity and issued premium by sum.

## P8 and P9 release order

1. Verify recovery and the migration history. Use a disposable Supabase project for rehearsal. Apply missing migrations in order through 007. Existing installations through 004 need only 005_sync.sql, 006_stages.sql and 007_analytics.sql. Never rerun earlier migrations.
2. Use a GitHub revision containing the new code. The README button imports the default branch into Vercel and requests variable names. It does not provision Supabase, execute SQL or create users. Complete the README provisioning and isolated deployment checks before production.
3. Confirm owner-only More → Stages, reorder and archive an unused stage, block deletion of a used one, rename a won stage and compare history and current reports. Reopen Leads in the installed PWA to refresh its stage list.
4. Run TC01–28 with fictional fixtures. Compare monthly funnel counts and ranking ties across both teams. Check physical Android install, pending upgrade, reconnect, sign-out/back, CSV and screen sizes. Record evidence without secrets.

## Password recovery setup

Set the Supabase Auth Site URL to the hosted app origin. In the Reset password email template, use the following link.


    <a href="{{ .SiteURL }}/#reset={{ .TokenHash }}">Reset your LeadTrack password</a>

Configure Auth SMTP for delivery to workspace users. Verify with an authorized test inbox before launch. Open the link on mobile, set and confirm a new password, sign in, and verify that the same link cannot reset the password again. The hosted backend uses Supabase Auth for recovery. The local SQLite server does not send recovery emails.

## Meeting notification badges

Apply backend/supabase/migrations/008_meeting_notifications.sql after 007. Verify Agent requests sent to a DO and to the owner separately. Accept one and reschedule the other. Only the intended participant should see the count. Open Meetings and confirm clearing on another device after its next refresh.
