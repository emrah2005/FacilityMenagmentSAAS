# Decisions

One row per important decision. Add a separate file when the reasons need more space. Do not delete old decisions; mark them as replaced.

| #   | Date       | Decision                                                                                          | Status   |
| --- | ---------- | ------------------------------------------------------------------------------------------------- | -------- |
| 1   | 2026-12-24 | Residential building managers are the first customers                                             | Accepted |
| 2   | 2026-12-24 | One shared database per environment, isolated with Row Level Security                             | Accepted |
| 3   | 2026-12-24 | Web apps act as the signed-in user; the Supabase secret key exists only in Edge Functions         | Accepted |
| 4   | 2026-12-24 | The mobile technology is chosen in Phase 12                                                       | Accepted |
| 5   | 2026-12-24 | `main` only, with short feature branches                                                          | Accepted |
| 6   | 2026-12-24 | Macedonian, Albanian and English are supported from Phase 4                                       | Accepted |
| 7   | 2026-12-24 | New database objects are not reachable through the API without an explicit grant                  | Accepted |
| 8   | 2026-12-26 | Product plan v2 replaces the phases of the first plan; decisions 4 and 6 follow its phase numbers | Accepted |
| 9   | 2026-12-26 | Company, property, building, then units; residential charges stay as Phase 4b                     | Accepted |
| 10  | 2026-12-26 | A QR report creates a work order at once; several reports can share one                           | Accepted |
| 11  | 2026-12-26 | Each company gets its own copy of the standard roles                                              | Accepted |
| 12  | 2026-12-26 | Contractors and tenants are external users, not company members                                   | Accepted |
| 13  | 2026-12-26 | MKD by default, EUR also possible; totals never mix them                                          | Accepted |
| 14  | 2026-12-26 | Light theme only at first                                                                         | Accepted |
| 15  | 2026-12-26 | "Facilio" is not used; "Facility Management" is a working name until QR printing                  | Accepted |
| 16  | 2026-12-26 | Public sign-up is closed. Accounts are created by us and later by invitation                      | Proposed |

Reasons are in the [architecture document](../architecture/architecture-proposal.md) and [product plan v2](../architecture/product-plan-v2.md).

## Still open

| Question                                    | Needed before           |
| ------------------------------------------- | ----------------------- |
| Who is Developer 1, 2 and 3                 | Phase 2                 |
| Hours per week for each founder             | Phase 2                 |
| Private repository in a GitHub organisation | First push              |
| Legal entity and ownership agreement        | First customer contract |
| Product name and domain                     | Phase 4a, QR printing   |
| How customers pay us                        | First paying customer   |
