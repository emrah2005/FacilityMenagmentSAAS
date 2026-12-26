# Feature status

**Date:** 26 December 2026. Update this file whenever a feature changes.

- **COMPLETE**: works end to end on the hosted development project.
- **PARTIALLY COMPLETE**: real code connected to the database, but parts or hosted checks are missing.
- **UI ONLY**: screens without a backend.
- **NOT IMPLEMENTED**: no code.
- **BROKEN**: exists and fails.
- **NEEDS SECURITY REVIEW**: added to another label when access rules need a second look.

Nothing is currently known to be broken.

## Company web app

| Feature                                                            | Status                                    | Notes                                                                                                                                                      |
| ------------------------------------------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in, sign-out, company creation                                | COMPLETE                                  | Used by a founder on the hosted project                                                                                                                    |
| Password reset                                                     | PARTIALLY COMPLETE                        | Not repeated with a real email                                                                                                                             |
| Properties, buildings, floors, units                               | PARTIALLY COMPLETE                        | Adding, changing, archiving and deleting work on the hosted project. Contacts and owners are missing                                                       |
| Property contacts, owners, documents, finance                      | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Overview                                                           | PARTIALLY COMPLETE                        | Real numbers for properties and work orders. No costs, contractors or charts                                                                               |
| Work orders: list, filters, details, edit                          | PARTIALLY COMPLETE                        | Full flow passed through the screens on the hosted project. No photos or costs                                                                             |
| Work order steps, approval, assigning, history                     | COMPLETE                                  | Same flow                                                                                                                                                  |
| Messages: colleagues only, or also the resident                    | COMPLETE                                  | Same flow                                                                                                                                                  |
| Work order photos, costs, assets, response targets                 | NOT IMPLEMENTED                           |                                                                                                                                                            |
| QR codes: add, print, download, switch off, replace, report counts | PARTIALLY COMPLETE, NEEDS SECURITY REVIEW | Hosted screens passed. No codes for assets. Not scanned with a real phone                                                                                  |
| Employees, invitations, teams, schedules                           | NOT IMPLEMENTED                           | Invitations need an email service                                                                                                                          |
| Contracts and responsibility                                       | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Contractors and their portal                                       | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Assets and recurring maintenance                                   | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Finance, reports, exports                                          | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Notifications                                                      | NOT IMPLEMENTED                           |                                                                                                                                                            |
| Super Admin, plans, company settings                               | NOT IMPLEMENTED                           | Only one setting exists: reports without an account                                                                                                        |
| Staff screens in Macedonian and English                            | PARTIALLY COMPLETE                        | Macedonian by default, with a switch. A native speaker still has to read the texts. The new company and new password screens were not opened in Macedonian |
| TED logo, colours and fonts from the Canva kit                     | COMPLETE                                  | Checked at 1440 and 360 pixels                                                                                                                             |
| Design preview at `/preview`                                       | UI ONLY                                   | Sample data on purpose. Does not exist in production                                                                                                       |

## Residents

| Feature                                               | Status                                    | Notes                                                                                                         |
| ----------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Report a problem with a QR code, without an account   | PARTIALLY COMPLETE, NEEDS SECURITY REVIEW | Macedonian and English. Passed through the screens on the hosted project. No limit per visitor and no CAPTCHA |
| Follow a report with a private link, answer questions | PARTIALLY COMPLETE, NEEDS SECURITY REVIEW | Same                                                                                                          |
| Photos and video                                      | NOT IMPLEMENTED                           | Needs file checks and private storage first                                                                   |
| Resident accounts, linked units, announcements        | NOT IMPLEMENTED                           |                                                                                                               |

## Workers

| Feature                                                  | Status             | Notes                                                             |
| -------------------------------------------------------- | ------------------ | ----------------------------------------------------------------- |
| Technicians see and update their own work in the web app | PARTIALLY COMPLETE | Passed through the screens on the hosted project at phone size    |
| Worker app for Android and iOS                           | NOT IMPLEMENTED    | See [mobile architecture](../architecture/MOBILE_ARCHITECTURE.md) |
| Offline work, time, materials, asset scanning            | NOT IMPLEMENTED    |                                                                   |

## The 15 test scenarios

"Local" means the real migrations on an in-process Postgres and a stand-in for the Supabase API. It is not proof for the hosted project. "Hosted database" means the same steps ran on Supabase itself in a transaction that was undone, without the app screens.

| #   | Scenario                                | Result                                                                   |
| --- | --------------------------------------- | ------------------------------------------------------------------------ |
| 1   | Companies are separated                 | Hosted: passed in screens and with direct API calls, 16 tables and views |
| 2   | Residents see only their own request    | Hosted screens: passed, by private link. Accounts do not exist           |
| 3   | A worker cannot open unassigned tickets | Hosted screens: passed                                                   |
| 4   | Contractors see only their work         | Not run: no contractors                                                  |
| 5   | QR request                              | Hosted screens: passed                                                   |
| 6   | Manager reviews and assigns             | Hosted screens: passed                                                   |
| 7   | Worker update from mobile               | Not run: no mobile app                                                   |
| 8   | Resident sees updates                   | Hosted screens: passed                                                   |
| 9   | Manager closes                          | Hosted screens: passed                                                   |
| 10  | History is kept                         | Hosted screens: passed                                                   |
| 11  | Attachments                             | Not run: do not exist                                                    |
| 12  | Notifications                           | Not run: do not exist                                                    |
| 13  | Finance                                 | Not run: does not exist                                                  |
| 14  | Preventive maintenance                  | Not run: does not exist                                                  |
| 15  | Password recovery and session expiry    | Local: passed for recovery links and closed pages. Real email not tested |

## Test runs on 26 December 2026

| Check                                                                    | Result                                                |
| ------------------------------------------------------------------------ | ----------------------------------------------------- |
| ESLint, TypeScript, Prettier                                             | No errors                                             |
| Unit tests                                                               | 34 of 34                                              |
| Database tests, hosted: work orders and QR reporting, always undone      | 139 of 139, plus the full flow from report to closure |
| Database tests, local                                                    | 229 of 229                                            |
| Production build                                                         | Passed                                                |
| Browser suite on desktop and phone sizes                                 | 14 of 14                                              |
| Browser flows, local: sign-in, properties, work orders, resident reports | 12, 22, 17 and 15 steps passed                        |
| Browser flow, hosted: from QR code to closed work order                  | 23 of 23                                              |
| Roles and company separation, hosted: screens and direct API calls       | 14 of 14                                              |
| All staff screens in Macedonian, hosted, at 1440 and 360 pixels          | Passed, no sideways scrolling                         |

The hosted flows used two test companies, "TEST E2E Company A" and "TEST E2E Company B". They stay on the development project for the next run. Their QR codes are switched off. Work orders cannot be deleted by design.

Not tested: adding employees through a screen (no such screen; test members were added in the database), scanning with a real phone, the password reset email, the report limits through the screens (they pass in the database tests), and the Administrator and Facility manager roles through the screens
