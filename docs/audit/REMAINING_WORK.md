# Remaining work

**Date:** 26 December 2026. Each step ends with tested, usable screens. Status per feature is in [feature status](FEATURE_STATUS.md).

| #   | Step                                               | Contains                                                                                                       | Waits for                                   |
| --- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1   | Finish the release of work orders and QR reporting | **Done.** Full run through the screens on the hosted development project                                       | A scan with a real phone                    |
| 2   | Both languages                                     | **Built.** Texts are in `lib/i18n/staff.ts` and `lib/i18n/resident.ts`                                         | A native speaker reads the Macedonian texts |
| 3   | Photos and documents                               | Private storage, type and size checks, removal of location data from photos, photos in reports and work orders | Nothing                                     |
| 4   | Employees                                          | Invitations, roles, property assignment, teams                                                                 | Email service for real invitations          |
| 5   | Notifications                                      | In-app first, then email, with preferences                                                                     | Email service for the email part            |
| 6   | Resident accounts                                  | Invitation, linked units, own requests, announcements                                                          | Steps 4 and 5                               |
| 7   | Contracts and responsibility                       | Scope, exclusions, limits, renewal dates. The app suggests; a person decides                                   | Nothing                                     |
| 8   | Contractors                                        | Records, assigning work, own limited access                                                                    | Steps 4 and 7                               |
| 9   | Assets and recurring maintenance                   | Asset records and QR codes, schedules, checklists                                                              | Nothing                                     |
| 10  | Finance                                            | Costs, invoices, payments, budgets, MKD and EUR with the stored rate                                           | Step 7                                      |
| 11  | Worker app                                         | See [mobile architecture](../architecture/MOBILE_ARCHITECTURE.md)                                              | Steps 3 and 5, Flutter                      |
| 12  | Reports, exports, plans, Super Admin               | PDF and CSV, company limits                                                                                    | Step 10                                     |
| 13  | Final checks                                       | All 15 scenarios on the hosted project, backup test, monitoring                                                | All steps                                   |

## Needed from the founders

| What                                                               | Why                                                      |
| ------------------------------------------------------------------ | -------------------------------------------------------- |
| Email service with its own domain                                  | Invitations, notifications, password resets              |
| Domain for the name TED, and a check that the name is free to use  | The printed QR codes and emails need a permanent address |
| Public web address, set as `SITE_URL`                              | Printed QR codes contain it and cannot be changed later  |
| Flutter on the development computer, a Mac for iOS, store accounts | Worker app                                               |
| Private GitHub repository                                          | The code is visible to everyone now                      |
