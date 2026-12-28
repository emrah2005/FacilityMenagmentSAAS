# Plan: employees, departments and work order assignment

**Date:** 26 December 2026. **Status:** migrations A and B are on the hosted development project. B became two files, with invitations and helpers added. Migration C, accept, decline and pause are not built.

## What exists and stays

| Need                                                  | Already there                                                           | Gap                                                                        |
| ----------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| People, roles, permissions                            | `organization_members`, `roles`, `role_permissions`                     | No screen to add, invite or deactivate anybody                             |
| Limit to certain properties                           | `property_scope`, `member_properties`                                   | No screen                                                                  |
| Manual assignment                                     | `assign_work_order`, `work_order_candidates`, `work_orders.assignee_id` | No department, workload or reassignment reason                             |
| Work steps and history                                | `work_order_transitions`, `work_order_events`                           | No accept, decline or plain pause                                          |
| Workers see only their jobs                           | Row Level Security on `work_orders`                                     | After a reassignment the previous worker loses all sight of their own work |
| Audit log                                             | `audit_logs`                                                            | Must not copy phone numbers and emails, because entries cannot be erased   |
| Notifications, departments, availability, invitations | Nothing                                                                 | New                                                                        |

Automatic assignment does not exist and is not added.

## Database changes

All changes add to the schema. No row or earlier migration is deleted. Each migration is shown before it is applied to the development project.

### Migration A: employees and departments

| Change                        | Content                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| New `departments`             | Company, name, active or not. The nine defaults are added to new and existing companies                                                           |
| New `employees`               | Company, full name, email, phone, job position, skills (list), availability, active or not, link to the login (`member_id`, empty until accepted) |
| New `employee_departments`    | Which employee is in which departments                                                                                                            |
| New `employee_absences`       | First and last day only. No reason, because illness is health data                                                                                |
| New `invitations`             | Employee, role, properties, hash of a single-use token, valid for 7 days                                                                          |
| New column on `organizations` | Whether an employee may be in several departments. Default: yes                                                                                   |
| Existing members              | Each gets one employee record, so that they stay available for assignment                                                                         |
| Extended account deletion     | Also removes the person's employee details and copied names                                                                                       |

### Migration B: assignment and notifications

| Change                                 | Content                                                                                                                               |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| New column `work_orders.department_id` | Optional, so companies without departments keep working                                                                               |
| New `work_order_assignments`           | One row per period: employee, department, who assigned, when, reason, accepted or declined, end. The open assignment gets a first row |
| New status `paused`, with its steps    | Added to the allowed list. All present steps stay                                                                                     |
| New assignment function                | Checks permission, department, employee and reason. The old function stays until the new screens are live                             |
| New workload function                  | Numbers for managers who may assign                                                                                                   |
| New `notifications`                    | Recipient, type, work order, read time. Written in the same transaction as the change                                                 |

### Migration C: offline actions

| Change                          | Content                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| New `private.worker_actions`    | A key per action, so sending it twice stores it once                                                   |
| New function for worker actions | Takes the key, the assignment, the status the worker saw, the action, a note and the time on the phone |

## Rules

**Access**

- Adding, inviting and changing employees and departments: `members.manage` (Owner and Administrator today).
- Assigning: `work_orders.manage`, and only for the manager's own properties.
- Phone and email: only with `members.read`. Colleagues see names.
- Nobody can give a role with more rights than their own. Only an Owner can appoint an Owner, and the last Owner cannot be deactivated.
- Every link between tables includes the company, so records of two companies cannot be connected.

**Assignment**

1. The manager chooses a department, compares its employees, and chooses one. The employee must be in the chosen department.
2. An employee needs a working login to receive work. Until then they are listed as "not joined yet".
3. An unavailable employee can still be chosen, after a clear warning.
4. Reassignment needs a reason. The earlier assignment is closed, never overwritten. If work had started, the work order returns to "assigned" for the new employee.
5. An employee can decline with a reason. The manager is notified and decides; the system never picks somebody else.
6. Deactivating an employee with open work first shows that work. It stays visible as needing a new person.
7. The previous employee keeps their own past assignments: number, title, place, dates and their own notes. They do not see later notes or photos.

**Workload**

| Number       | Meaning                                                               |
| ------------ | --------------------------------------------------------------------- |
| Assigned     | All unfinished work orders of the employee                            |
| Active       | Those in progress                                                     |
| Overdue      | Unfinished, with a due date before today                              |
| Availability | Set by hand or by a planned absence. "Not set" until somebody sets it |

Availability is never guessed from the number of tasks.

**Notifications:** new assignment, reassignment, priority, due date, manager message, declined or blocked work, and work waiting for checking. The person who made the change gets none. Email and push can later be sent from the same records; no unused tables are added for them now.

**Offline conflicts:** if the job was reassigned while the worker was offline, the server does not change the status. It keeps the worker's note and time on their own assignment, marks it as sent late, and notifies the manager. The app tells the worker what happened.

## Build order

| Part | Result                                                                                    | Tested by                                                                                |
| ---- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1    | Employees and departments: list, add, edit, deactivate, skills, availability, invitations | Database tests for roles and two companies; browser run in Macedonian and English        |
| 2    | Department, employee comparison, assignment, reassignment, history                        | Workload numbers, wrong company, wrong role, two managers at once, the whole QR workflow |
| 3    | "My work" for employees: accept, decline, start, pause, report a problem, complete        | Access of current, previous and unrelated employees                                      |
| 4    | In-app notifications                                                                      | Right recipient, once, nothing after losing access                                       |
| 5    | Offline actions on the server                                                             | Repeated, late and conflicting actions                                                   |

## Cannot be finished or tested yet

- **Status (26 December 2026):** parts 1, 2 and 4 are built. Of part 3, My tasks, start and complete exist; accept, decline and pause do not. Part 5 is not built. Results are in the [feature status](../audit/FEATURE_STATUS.md).
- **Real invitations:** a new employee must confirm their email address, which needs the email service. Until then this runs only with local tests and test logins.
- **Offline use on a phone:** the Flutter app does not exist, and Flutter is not installed. Part 5 prepares and tests the server only.
- **Push and email notifications:** need Firebase and the email service.
- **Documents such as PDFs:** photos are built; documents are not.
- One login works in one company for now, because the app has no company switcher.
