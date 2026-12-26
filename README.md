# TED Facility Management

Software for companies that manage residential buildings in North Macedonia.

**Status:** Sign-in, companies, properties and units work on the hosted development project. Work orders and QR reporting passed a full run there too, from the code on the wall to the closed work order. [Feature status](docs/audit/FEATURE_STATUS.md) shows what is verified and what is missing.

## Start on your computer

You need [Node.js 24](https://nodejs.org), [Docker Desktop](https://www.docker.com/products/docker-desktop/) and Git.

```sh
npm install --global pnpm@12.30.1
pnpm install
pnpm dev
```

Open <http://localhost:3000>. Without a database nobody can sign in, but the sign-in page links to the design preview at `/preview/overview`. The preview exists only in development.

### For testers

Testers use the shared development project, so they need no Docker. Ask a founder for the project address, the publishable key and your sign-in. Do not post them in this repository.

1. Do the steps above, but stop before `pnpm dev`.
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Run `pnpm dev`, open <http://localhost:3000> and sign in.

Everyone shares the same test data. Use invented names, never real residents. [Feature status](docs/audit/FEATURE_STATUS.md) shows what can be tested.

### Use your own database

1. Run `pnpm db:reset`, or `pnpm exec supabase start` the first time. This needs Docker.
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in both values from `pnpm exec supabase status`.
3. Create your first user in Supabase Studio under Authentication. Public sign-up is closed.
4. Restart `pnpm dev`, open <http://localhost:3000> and sign in. The app then asks for your company.

| Variable                               | Meaning                                                    |
| -------------------------------------- | ---------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Address of the Supabase project                            |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key. A secret key stops the build              |
| `SITE_URL`                             | Public address inside QR codes. Set it before printing any |

### Open the app on a phone

1. Connect the phone and the computer to the same Wi-Fi and run `pnpm dev`.
2. Open the `Network` address that the command prints, for example `http://192.168.1.12:3000`. The address can change.

Only addresses that start with `192.168.` are allowed, in `apps/web/next.config.ts`. Everyone on the same Wi-Fi can open the sign-in page while the app runs. Password reset links open only on the computer.

### Hosted project

On a hosted project, open Authentication, then URL Configuration. Set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/confirm` to the redirect URLs. Request password resets from the app, not from the Supabase dashboard, because the dashboard link does not open our reset page. Supabase's built-in email is only for testing: connect an email service before customers use the app.

Keep at least 15 GB free on the drive where Docker stores its data. Docker's storage can be damaged when that drive fills up.

## Commands

| Command                                    | What it does                                                               |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `pnpm dev`                                 | Starts the web app                                                         |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Code checks and unit tests                                                 |
| `pnpm build`, then `pnpm test:e2e`         | Browser tests on the production build                                      |
| `pnpm format`                              | Formats all files                                                          |
| `pnpm db:start`, `pnpm db:stop`            | Starts or stops the local database                                         |
| `pnpm db:reset`                            | Rebuilds the local database from migrations and **deletes its local data** |
| `pnpm db:lint`, `pnpm db:test`             | Database checks and security tests                                         |

Before the first browser test, run `pnpm --filter web exec playwright install --only-shell chromium`.

## Texts, name and colours

Texts for staff are in `apps/web/src/lib/i18n/staff.ts`, for residents in `resident.ts` beside it. Add every text in both languages; the type check fails when one is missing. The name is in `apps/web/src/lib/brand.ts`, colours in `apps/web/src/app/globals.css`. They follow the TED brand kit in Canva.

## Folders

| Folder     | Content                                         |
| ---------- | ----------------------------------------------- |
| `apps/web` | Next.js web app                                 |
| `supabase` | Migrations, test data and database tests        |
| `docs`     | Architecture, decisions, workflows and runbooks |

`packages/contracts` is added in Phase 2, when there are shared types to put in it.

## Read next

- [Audit](docs/audit/PROJECT_AUDIT.md), [feature status](docs/audit/FEATURE_STATUS.md) and [remaining work](docs/audit/REMAINING_WORK.md)
- [System](docs/architecture/SYSTEM_ARCHITECTURE.md), [database](docs/architecture/DATABASE_ARCHITECTURE.md) and [mobile](docs/architecture/MOBILE_ARCHITECTURE.md) architecture
- [Approved architecture proposal](docs/architecture/architecture-proposal.md)
- [Decisions](docs/decisions/README.md)
- [How we work](docs/workflows/development.md)
- [Accounts and staging setup](docs/runbooks/accounts-and-staging.md)
- [Interview guide for building managers](docs/research/manager-interview-guide.md)
- [Product plan v2](docs/architecture/product-plan-v2.md)
- [Database schema](docs/database/schema-proposal.md)
