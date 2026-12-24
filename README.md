# Facility Management

Software for companies that manage residential buildings in North Macedonia.

**Status:** Phase 1, project setup. No product features yet.

## Start on your computer

You need [Node.js 24](https://nodejs.org), [Docker Desktop](https://www.docker.com/products/docker-desktop/) and Git.

```sh
npm install --global pnpm@12.30.1
pnpm install
pnpm dev
```

Open <http://localhost:3000>. Docker is needed only for the database commands.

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
