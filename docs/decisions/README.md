# Decisions

One row per important decision. Add a separate file when the reasons need more space. Do not delete old decisions; mark them as replaced.

| #   | Date       | Decision                                                                                  | Status   |
| --- | ---------- | ----------------------------------------------------------------------------------------- | -------- |
| 1   | 2026-12-24 | Residential building managers are the first customers                                     | Accepted |
| 2   | 2026-12-24 | One shared database per environment, isolated with Row Level Security                     | Accepted |
| 3   | 2026-12-24 | Web apps act as the signed-in user; the Supabase secret key exists only in Edge Functions | Accepted |
| 4   | 2026-12-24 | The mobile technology is chosen in Phase 12                                               | Accepted |
| 5   | 2026-12-24 | `main` only, with short feature branches                                                  | Accepted |
| 6   | 2026-12-24 | Macedonian, Albanian and English are supported from Phase 4                               | Accepted |
| 7   | 2026-12-24 | New database objects are not reachable through the API without an explicit grant          | Accepted |

Reasons are in the [architecture document](../architecture/architecture-proposal.md).

## Still open

| Question                                    | Needed before           |
| ------------------------------------------- | ----------------------- |
| Who is Developer 1, 2 and 3                 | Phase 2                 |
| Hours per week for each founder             | Phase 2                 |
| Private repository in a GitHub organisation | First push              |
| Legal entity and ownership agreement        | First customer contract |
| Product name and domain                     | Phase 6                 |
| How customers pay us                        | First paying customer   |
