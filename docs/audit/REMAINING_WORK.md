# Remaining work

**Date:** 27 December 2026. Each step ends with tested, usable screens. Status per feature is in [feature status](FEATURE_STATUS.md).

| #   | Step                                               | Contains                                                                                                                                                     | Waits for                                   |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| 1   | Finish the release of work orders and QR reporting | **Done.** Full run through the screens on the hosted development project                                                                                     | A scan with a real phone                    |
| 2   | Both languages                                     | **Built.** Texts are in `lib/i18n/staff.ts` and `lib/i18n/resident.ts`                                                                                       | A native speaker reads the Macedonian texts |
| 3   | Photos and documents                               | **Photos done** on the hosted project. PDF documents for contractors and equipment work there too                                                            | Nothing                                     |
| 4   | Employees                                          | **Works on the hosted development project:** invitations, accounts, roles, departments, lead and helpers, My tasks. Still missing: accept, decline and pause | Email service for real invitations          |
| 5   | Notifications                                      | **In-app works on the hosted development project**, with preferences. Email and push: only the queue exists                                                  | Email service; Firebase                     |
| 6   | Resident accounts                                  | Invitation, linked units, own requests, announcements                                                                                                        | Steps 4 and 5                               |
| 7   | Contracts and responsibility                       | Scope, exclusions, limits, renewal dates. The app suggests; a person decides                                                                                 | Nothing                                     |
| 8   | Contractors                                        | **Works on the hosted development project:** records, documents, assigning work, costs, activity. Still missing: own limited access                          | Nothing                                     |
| 9   | Equipment and regular maintenance                  | **Works on the hosted development project:** records, plans, automatic work orders. Still missing: QR codes for equipment, checklists                        | Nothing                                     |
| 10  | Finance                                            | Costs, invoices, payments, budgets, MKD and EUR with the stored rate                                                                                         | Step 7                                      |
| 11  | Worker app                                         | See [mobile architecture](../architecture/MOBILE_ARCHITECTURE.md)                                                                                            | Steps 3 and 5, Flutter                      |
| 12  | Reports, exports, plans, Super Admin               | PDF and CSV, company limits                                                                                                                                  | Step 10                                     |
| 13  | Final checks                                       | All 15 scenarios on the hosted project, backup test, monitoring                                                                                              | All steps                                   |

## Smaller gaps

- A deleted building was once seen in the list directly after its deletion on the hosted project. The app now clears its stored pages after every change. The fault could not be reproduced on the development computer, with or without that change.

- Deleting a login works only from the Supabase dashboard. People cannot do it themselves in the app.
- Only the owner's right to leave is protected. There is no screen to make somebody else the owner; it comes with step 4.
- Names inside notes and messages that people typed are not removed with a login.
- A lawyer has to confirm what a company may or must keep when a person asks for deletion.

## Needed from the founders

| What                                                               | Why                                                      |
| ------------------------------------------------------------------ | -------------------------------------------------------- |
| Email service with its own domain                                  | Invitations, notifications, password resets              |
| Domain for the name TED, and a check that the name is free to use  | The printed QR codes and emails need a permanent address |
| Public web address, set as `SITE_URL`                              | Printed QR codes contain it and cannot be changed later  |
| Flutter on the development computer, a Mac for iOS, store accounts | Worker app                                               |
| Private GitHub repository                                          | The code is visible to everyone now                      |
