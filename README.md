# Facility Management

Software for companies that manage residential buildings in North Macedonia.

**Status:** Phase 2, foundation. Sign-in, password reset and creating a company work. Signing in and creating a company have been used on the hosted Supabase project; password reset and the isolation tests have run only against a stand-in. Overview and Properties exist as a design preview with sample data.

## Start on your computer

You need [Node.js 24](https://nodejs.org), [Docker Desktop](https://www.docker.com/products/docker-desktop/) and Git.

```sh
npm install --global pnpm@12.30.1
pnpm install
pnpm dev
```

Open <http://localhost:3000>. Without a database nobody can sign in, but the sign-in page links to the design preview at `/preview/overview`. The preview exists only in development.

### Connect the database

1. Run `pnpm db:reset`, or `pnpm exec supabase start` the first time. This needs Docker.
2. Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in both values from `pnpm exec supabase status`.
3. Create your first user in Supabase Studio under Authentication. Public sign-up is closed.
4. Restart `pnpm dev`, open <http://localhost:3000> and sign in. The app then asks for your company.

| Variable                               | Meaning                                       |
| -------------------------------------- | --------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Address of the Supabase project               |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key. A secret key stops the build |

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

## Folders

| Folder     | Content                                         |
| ---------- | ----------------------------------------------- |
| `apps/web` | Next.js web app                                 |
| `supabase` | Migrations, test data and database tests        |
| `docs`     | Architecture, decisions, workflows and runbooks |

`packages/contracts` is added in Phase 2, when there are shared types to put in it.

## Read next

- [Architecture](docs/architecture/architecture-proposal.md)
- [Decisions](docs/decisions/README.md)
- [How we work](docs/workflows/development.md)
- [Accounts and staging setup](docs/runbooks/accounts-and-staging.md)
- [Interview guide for building managers](docs/research/manager-interview-guide.md)
- [Product plan v2](docs/architecture/product-plan-v2.md)
- [Database schema](docs/database/schema-proposal.md)
