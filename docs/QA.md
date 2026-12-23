# Acceptance test matrix

Use a disposable synthetic dataset with owner M, DO-A supervising A1 and A2, and DO-B supervising B1. Give each agent a distinct lead and private note. Include an empty month. Isolate destructive scenarios with fresh fixtures. Use separate authenticated sessions for each role. All tests below are planned.

M = Must-have, S = Should-have, B = Bonus. Phase denotes the final gate for that case. Verify permissions at the server boundary and in the UI.

| ID | Level | Phase | Action and expected result |
| --- | --- | --- | --- |
| TC01 | M | P1 | Sign in as each role and verify the corresponding home. |
| TC02 | M | P1 | Use an incorrect password. Expect a generic error and no session. |
| TC03 | M | P1 | DO-A creates an agent. Sign in and verify DO-A membership. |
| TC04 | S | P4 | Deactivate A1 with a session open. Further access and new login fail. DO-A still sees the leads. |
| TC05 | S | P4 | Reassign A1 leads to A2. Compare history, actors and timestamps before and after. |
| TC06 | M | P3 | DO-A lists leads and dashboard totals. B1 contributes no rows or values. |
| TC07 | M | P2 | Open a B1 lead URL as DO-A. Access is denied without disclosing details. |
| TC08 | M | P2 | Request A2 and B1 leads through the API as A1. Neither returns lead data. |
| TC09 | M | P1 | As agent open admin page and request an admin operation. Both fail without side effects. |
| TC10 | M | P3 | Owner sees records and dashboard contributions from both teams. |
| TC11 | M | P2 | Save a valid new lead. Reload and verify first stage. |
| TC12 | M | P2 | Try blank name and invalid mobile independently. Each identifies the field and prevents saving. |
| TC13 | M | P2 | A2 submits A1's mobile. Block duplicate without exposing notes. |
| TC14 | M | P2 | Change stage and reload. Verify old and new stages, user and time. |
| TC15 | B | P8 | Owner adds and reorders a stage. Verify order on web and installed PWA. |
| TC16 | B | P8 | Attempt deletion of an in-use stage. Reject and preserve references. |
| TC17 | S | P4 | A1 requests DO-A, then separately M. Only the chosen recipient sees each inbox item. |
| TC18 | S | P4 | Reschedule one request and decline another. A1 sees updated statuses and reasons. |
| TC19 | M | P3 | Set policy target to four and issue one. Expect 25%. |
| TC20 | M | P3 | Reverse the only issuance. Policy count and actual premium return to zero. |
| TC21 | S | P5 | Combine all filters. Compare detail IDs and CSV across pages, count events and sum premium. |
| TC22 | S | P5 | Record events at 18:29:59 and 18:30:00 UTC on January 31. Expect January and February IST respectively. |
| TC23 | M | P3 | Open empty month. Expect clear empty state without errors or NaN. |
| TC24 | S | P6 | Install on Android and launch full screen. iPhone optional. |
| TC25 | B | P7 | Save offline, reconnect and reopen. Exactly one lead persists. |
| TC26 | S | P6 | Log out on shared phone. Check cache, back navigation and next session for residual leads. |
| TC27 | B | P7 | Upgrade with pending leads. Verify new version loads and pending records survive and sync once. |
| TC28 | S | P6 | Give a fresh Vercel account operator only the README. Verify working deployment and login. |

## Additional checks beyond the numbered cases

- P1–P3 — Confirm registration disabled, no privileged keys in browser output, concurrent duplicate submissions save once and expected premium never contributes to actuals.
- P4 — One visit plus one completed DO meeting gives two. Replay completion and expect two. Prevent DO deactivation until all agents move.
- P5 — Freeze time just before and at 14 days. Test each reset independently, then exclude issued and lost leads. Verify other teams never appear in export.
- P6 — Test lead entry, history and navigation at 360 px. Confirm no clipped actions.
- P7 — Simulate interrupted acknowledgement, mobile conflict and logout warning. Confirm a different user cannot sync pending records.
- P8–P9 — Exercise classification, archival, analytics and deploy button as described in the [plan](PHASES.md).
