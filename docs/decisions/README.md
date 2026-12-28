# Decisions

One row per important decision. Add a separate file when the reasons need more space. Do not delete old decisions; mark them as replaced.

| #   | Date       | Decision                                                                                                                                                                                               | Status         |
| --- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| 1   | 2026-12-24 | Residential building managers are the first customers                                                                                                                                                  | Accepted       |
| 2   | 2026-12-24 | One shared database per environment, isolated with Row Level Security                                                                                                                                  | Accepted       |
| 3   | 2026-12-24 | Web apps act as the signed-in user; the Supabase secret key exists only in Edge Functions                                                                                                              | Accepted       |
| 4   | 2026-12-24 | The mobile technology is chosen in Phase 12                                                                                                                                                            | Accepted       |
| 5   | 2026-12-24 | `main` only, with short feature branches                                                                                                                                                               | Accepted       |
| 6   | 2026-12-24 | Macedonian, Albanian and English are supported from Phase 4                                                                                                                                            | Accepted       |
| 7   | 2026-12-24 | New database objects are not reachable through the API without an explicit grant                                                                                                                       | Accepted       |
| 8   | 2026-12-26 | Product plan v2 replaces the phases of the first plan; decisions 4 and 6 follow its phase numbers                                                                                                      | Accepted       |
| 9   | 2026-12-26 | Company, property, building, then units; residential charges stay as Phase 4b                                                                                                                          | Accepted       |
| 10  | 2026-12-26 | A QR report creates a work order at once; several reports can share one                                                                                                                                | Accepted       |
| 11  | 2026-12-26 | Each company gets its own copy of the standard roles                                                                                                                                                   | Accepted       |
| 12  | 2026-12-26 | Contractors and tenants are external users, not company members                                                                                                                                        | Accepted       |
| 13  | 2026-12-26 | MKD by default, EUR also possible; totals never mix them                                                                                                                                               | Accepted       |
| 14  | 2026-12-26 | Light theme only at first                                                                                                                                                                              | Accepted       |
| 15  | 2026-12-26 | "Facilio" is not used; "Facility Management" is a working name until QR printing                                                                                                                       | Accepted       |
| 16  | 2026-12-26 | Public sign-up is closed. Accounts are created by us and later by invitation                                                                                                                           | Replaced by 17 |
| 17  | 2026-12-26 | Companies register themselves with a verified email address. Needs an email service first                                                                                                              | Accepted       |
| 18  | 2026-12-26 | The build order follows the status report, which replaces the phase order of product plan v2                                                                                                           | Accepted       |
| 19  | 2026-12-26 | Public reports use four narrow database functions instead of an Edge Function with the secret key. They need no secret, and limits and checks run in the same transaction. Changes the approved schema | Proposed       |
| 20  | 2026-12-26 | One Flutter app, for workers first; residents stay on the web. Answers decision 4                                                                                                                      | Proposed       |
| 21  | 2026-12-26 | Technicians see only work assigned to them or added by them                                                                                                                                            | Accepted       |
| 22  | 2026-12-26 | The app uses the name, logo, colours and fonts of the TED brand kit in Canva. Replaces the working name of decision 15 and the colours estimated from Figma                                            | Accepted       |
| 23  | 2026-12-26 | Staff screens open in Macedonian; each person can switch to English                                                                                                                                    | Proposed       |
| 24  | 2026-12-26 | An edit is refused when somebody else changed the record meanwhile. The person reloads and enters it again; nothing is merged automatically                                                            | Proposed       |
| 25  | 2026-12-26 | Deleting a login removes the name from histories. The company's records stay, and the last person's company is suspended                                                                               | Proposed       |
| 26  | 2026-12-26 | One lead and any number of helpers. Only the lead can finish the work                                                                                                                                  | Proposed       |
| 27  | 2026-12-26 | An invitation is a link that the manager sends. The account belongs to the confirmed email address; no service-role key is used                                                                        | Proposed       |
| 28  | 2026-12-26 | Notifications are stored in the database first. Email and push are later sent from a queue                                                                                                             | Proposed       |
| 29  | 2026-12-27 | Contractors get no login at first. A manager assigns the work and takes the steps for them                                                                                                             | Proposed       |
| 30  | 2026-12-27 | Costs are never changed or deleted, only cancelled with a reason. Amounts are in denars for now                                                                                                        | Proposed       |
| 31  | 2026-12-27 | A maintenance plan creates its next work order only when the earlier one is finished. The database does it every hour with `pg_cron`                                                                   | Proposed       |

Reasons are in the [architecture document](../architecture/architecture-proposal.md) and [product plan v2](../architecture/product-plan-v2.md).

## Still open

| Question                                             | Needed before           |
| ---------------------------------------------------- | ----------------------- |
| Who is Developer 1, 2 and 3                          | Phase 2                 |
| Hours per week for each founder                      | Phase 2                 |
| Private repository in a GitHub organisation          | First push              |
| Legal entity and ownership agreement                 | First customer contract |
| Domain, and a check that the name TED is free to use | Phase 4a, QR printing   |
| How customers pay us                                 | First paying customer   |
