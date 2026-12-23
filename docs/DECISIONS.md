# Assumptions and open decisions

All entries are proposals, not approved requirements. IDs A1–A3 and Q1–Q6 follow the [PRD](../PRD.md). Use reversible defaults for prototypes. Resolve decisions affecting stored data, permissions or reporting before locking in the affected behavior. Record the chosen rule, date, rationale and affected tests here.

| ID | Phase | Question or assumption | Proposed working rule |
| --- | --- | --- | --- |
| A1 | P5 | When does inactivity start? | Start at creation and flag at 14 elapsed days inclusive. |
| A2 | P1 | How are owner-managed agents grouped? | Give the owner one direct team with the same duplicate rules as a DO team. |
| A3 | P1 | When are products and sources managed? | Include owner creation, rename and archival in initial setup. Preserve references. |
| Q1 | P2 | What is required and how are phones compared? | Require name and mobile. Trim names, strip spaces and hyphens, accept ten digits with optional +91 prefix and compare the ten digits. Require actual annual premium on issuance. |
| Q2 | P2–P3 | Which transitions and months count? | Permit moves between active stages including reversals. Credit the latest effective issuance month. Reversal removes that credit from the original month. Reissue credits the new month once. |
| Q3 | P4 | Who transfers records and keeps credit? | DOs reassign within their team. Only the owner moves agents across teams. Credit events to the agent at event time. Keep historical reports scoped to authorized data and resolve cross-team history visibility before enabling transfers. |
| Q4 | P4–P5 | Do owner meetings count? How are repeated visits displayed? | Count completed owner meetings like DO meetings. Show one row per qualifying event with its lead, so two visits yield two rows. |
| Q5 | P7 | What happens to pending leads at logout or conflict? | Offer cancel or sync first. Require explicit confirmation to discard pending entries before clearing local data. Keep duplicates visible for correction or explicit dismissal. |
| Q6 | P9 | What are the analytics definitions? | For leads created in the chosen IST month, count distinct leads reaching each stage and show share of cohort. Rank permitted agents by policies issued in that month, sharing rank on ties. |
| Q7 | P3 | How should zero or absent targets display? | Show actuals and a dash for percentage. Distinguish unset targets from zero. |
| Q8 | P8 | Can an in-use stage change classification? | Preserve classification for referenced stages until migration and reporting behavior is agreed. Deactivation stops new selection and keeps existing records readable. |
