# Proposed screen flows

Design for agents working at 360 px. Use visible labels, keyboard focus, readable status text and touch-friendly controls. Keep the primary action accessible without horizontal scrolling. Provide loading, empty, retry and permission states. Clear previous users' data before switching roles.

| Screen | User action | Expected feedback |
| --- | --- | --- |
| Sign-in | Enter credentials | Generic failure or role home. No registration link. |
| Owner home | Choose a team, add DOs or direct agents, manage products and sources | All-team overview with selected scope clearly visible. |
| DO home | Choose month and agent, edit four targets | Show actual, target and progress per metric. Later allow drill-down and reassignment. |
| Agent home | Review own month, upcoming follow-ups and leads. Select Add lead | Show own progress and a clear first-lead action when empty. |
| Lead form | Enter all [PRD](../PRD.md) M2 fields in customer, opportunity and activity groups | Inline validation, retained inputs on failure and a safe duplicate message. First stage set automatically. |
| Lead detail | Add note, log visit, schedule follow-up or change stage | Show current stage and timeline with actor and time. Prompt for actual premium when issuing. Refresh progress after a reversal. |
| Meetings | Agent selects recipient and time. Recipient responds and records outcome | Show status, changed time and reason to requester. Only recipient gets inbox actions. |
| Reports | Select metric or stale count, combine filters, inspect and export | Keep month and filters when returning. Explain repeated leads for meeting events. Display premium as a sum. |
| Team management | Deactivate agent and select replacement | Show retained leads and transfer result. Explain why a DO with agents cannot be deactivated. |
| Installed app | Open from Android home screen and log out | Full-screen launch and cleared private cache. In P7 distinguish saved locally, syncing, synced and needs attention. |
| Bonus administration and reports | Owner edits stages. Authorized users view funnel and rankings | Explain blocked deletions, cohort dates, ranking metric and ties. |

## Walkthrough for review

Create two teams. As A1, record a prospect after a visit and schedule a follow-up. Issue the policy and verify the monthly change as DO-A. As DO-B verify that the prospect never appears. From P4 include a meeting request before issuance. From P5 open the metric and reconcile the CSV. From P6 repeat the agent journey on an installed phone.
