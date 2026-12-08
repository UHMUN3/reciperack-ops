# Recipe Rack — Test Suite

**Course:** CS 650 - Project Two

> **Open this folder in VS Code** using **File > Open Folder** and select the `project-two-recipe-rack` directory. This gives you the full project structure in the sidebar. To read this README with formatting, right-click the file and choose **Open Preview**.

RecipeRack stores recipes and tells you what you can cook with the ingredients you have. This repository operationalizes the existing app with automated tests, security monitoring, a CI pipeline and a release process. Requires **Node 24** or later.

## Getting Started

```bash
# Terminal 1 — backend (port 3000)
cd backend && npm install && node seed.ts && node server.ts

# Terminal 2 — frontend (port 5173)
cd frontend && npm install && npm run dev
```

## Running

> These commands skip the one-time install and database seed.
> If you need to reset your data, see the **Database** section below.

```bash
# Terminal 1 — backend (port 3000)
cd backend && node server.ts

# Terminal 2 — frontend (port 5173)
cd frontend && npm run dev
```

The backend writes one JSON log entry per line to stdout. Optional settings:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `DB_PATH` | `backend/reciperack.db` | SQLite file |
| `RATE_LIMIT_MAX` | `1000` | Requests per IP per 15 minutes before 429 |
| `SLOW_REQUEST_MS` | `500` | Requests slower than this are logged as `perf:slow_request` (NFR-1) |
| `STATIC_DIR` | unset | Serve a built frontend (`frontend/dist`) from the same port |
| `TRUST_PROXY` | unset | Express `trust proxy` value when behind a load balancer (e.g. `1`) |

## Database

The database (`backend/reciperack.db`) is created and seeded during first-time setup. It persists across server restarts.

To reset the database to its original state, delete the file and re-seed:

```bash
cd backend && rm -f reciperack.db && node seed.ts
```

## Running the Tests

```bash
# Backend unit + integration tests (npm run test:coverage adds a coverage table)
cd backend && npm test

# E2E tests (stop your dev servers first — Playwright starts its own)
cd e2e && npm install && npx playwright install --with-deps chromium && npx playwright test
```

| Layer | Where | What it proves |
|---|---|---|
| Unit (32) | `backend/tests/service.test.ts` | Service rules: create, validation, search, match classification and order, missing ingredients |
| Integration (15) | `backend/tests/api.test.ts` | The real Express app over HTTP: status codes, JSON errors, security headers, rate limiting and log events |
| End-to-end (19) | `e2e/spec/*.spec.ts` | **F1** discovery (US-1), **F2** recipe lifecycle (US-2), **NF1** performance with 500 recipes (NFR-1), **NF2** input validation (NFR-2) |

Playwright runs the `functional` project (F1, F2, NF2) first and the `performance` project (NF1) after it, writes an HTML report to `e2e/playwright-report/` (`npx playwright show-report`) and attaches NF1 timings and step screenshots to it.

## Security Monitoring

`backend/server.ts` registers, in order: a request id (`X-Request-Id`), a JSON request logger, helmet security headers and a per-IP rate limiter on `/api`. A single error handler turns every failure into JSON (400, 404, 413, 429, 500) and never returns a stack trace. Events written to the log:

| Event | When |
|---|---|
| `http:request` | Every request: method, path, status, duration, IP, request id |
| `security:validation_failed` | Rejected input; field names only, never the values |
| `security:malformed_body` | Invalid JSON or a body over 100 kB |
| `security:not_found` / `security:unknown_route` | Missing recipes; probes of unknown API paths |
| `security:rate_limited` | A client exceeded `RATE_LIMIT_MAX` |
| `security:server_error` | Unexpected error, with the stack trace kept in the log only |
| `perf:slow_request` | A request exceeded the 500 ms NFR-1 budget |
| `audit:recipe_created` / `_updated` / `_deleted` | Data changes, by recipe id |

`GET /api/health` returns `{ status, version, database, uptimeSeconds }` (503 if the database is unavailable) for load balancers and uptime monitors; it is not rate limited.

To see the monitoring and its alert rules at work:

```bash
cd backend
RATE_LIMIT_MAX=150 node server.ts > server.log          # terminal 1
npm run monitor:simulate -- http://localhost:3000        # terminal 2
npm run monitor:report -- server.log
```

In CI, `npm audit` and GitHub's dependency review block high-severity vulnerable dependencies, and Dependabot (`.github/dependabot.yml`) opens weekly update pull requests.

## CI/CD Pipeline

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

```
backend tests ─┐
               ├─► end-to-end tests
frontend build ┘
dependency audit (in parallel)
```

`main` is protected: changes arrive only through pull requests, and the four jobs (**Backend tests**, **Frontend build**, **Dependency audit**, **End-to-end tests**) are required checks that must pass on a branch that is up to date with `main`. Force pushes and deletion are blocked, and administrators follow the same rules.

## Release Process

Versions follow [Semantic Versioning](https://semver.org/): **MAJOR** for breaking API, data or deployment changes, **MINOR** for backward-compatible features, **PATCH** for fixes. The version lives in `backend/package.json` and `frontend/package.json`, and every release has a section in `CHANGELOG.md`.

```bash
scripts/bump-version.sh minor          # on a branch: bumps both package.json files
# move the CHANGELOG "Unreleased" notes under the new version, open a PR, merge it
git switch main && git pull
git tag -a v1.2.0 -m "RecipeRack v1.2.0" && git push origin v1.2.0
```

The tag starts `.github/workflows/release.yml`, which checks the tag matches the package versions and the changelog, reruns the full CI pipeline, builds `reciperack-vX.Y.Z.tar.gz` (`scripts/package-release.sh`), starts it and smoke-tests it (`scripts/smoke-test.sh`), then publishes a GitHub Release with the bundle and its SHA-256 checksum.

**Deploying a release:** unpack the bundle, then `cd backend && npm ci --omit=dev && STATIC_DIR=../frontend/dist DB_PATH=/path/to/reciperack.db node server.ts`. **Rolling back:** redeploy the previous release's bundle against the same database (back the database up before each deploy; schema changes must stay backward compatible for one release). After either, `curl /api/health` confirms which version is live.

## Troubleshooting

**E2E tests time out or fail to start**
Playwright starts its own servers for testing (see `e2e/playwright.config.ts` for the ports it uses). If you have other servers running on those same ports, stop them first.

**"address already in use" errors**
Another process is using the port. Find and kill it using the port number from the error message:
```bash
lsof -ti:<PORT> | xargs kill
```

**Unit tests fail with assertion errors**
Read the assertion message carefully — it tells you what was expected vs. what was received. Use `console.log()` in the service function to inspect intermediate values.

**Playwright tests fail with "strict mode violation"**
This means a locator matched multiple elements. Use `.first()`, `.nth(n)`, or a more specific `filter()` to narrow the match.

**E2E requests use `127.0.0.1`, not `localhost`**
Vite listens on IPv6 only, and proxied API responses close their connection. Through `localhost`, Playwright's request client occasionally stalled for about 5 seconds when opening those connections, which failed NF1 intermittently. The tests therefore use one explicit address.

## Assignment Tasks

| # | Task | File | RC | Status |
|---|------|------|----|--------|
| TODO-1 | Implement 5 unit tests covering recipe creation, validation, search, and match classification in the service test file | `backend/tests/service.test.ts` | RC 2 | Done |
| TODO-2 | Implement Playwright e2e tests for ingredient autocomplete and match-classification display on the Discover page | `e2e/spec/f1-discovery.spec.ts` | RC 2 | Done |
| TODO-3 | Implement a Playwright e2e test for the full recipe CRUD lifecycle: create, edit, view details, and delete | `e2e/spec/f2-lifecycle.spec.ts` | RC 2 | Done |
| TODO-4 | Implement a Playwright e2e test verifying the discover endpoint responds within 1000ms with 500 recipes | `e2e/spec/nf1-performance.spec.ts` | RC 2 | Done |
| TODO-5 | Implement Playwright e2e tests verifying the API returns proper HTTP error responses for invalid input | `e2e/spec/nf2-validation.spec.ts` | RC 2 | Done |
| TODO-6 | Implement security monitoring middleware (e.g. helmet, rate limiting, request logging) in the backend | `backend/server.ts` | RC 3 | Done |
| TODO-7 | Configure the CI/CD pipeline to run unit tests and Playwright e2e tests on push and pull request | `.github/workflows/ci.yml` | RC 5 | Done |

## Rubric Criteria

| RC | Description | Coding |
|----|-------------|--------|
| RC 1 | Explain the benefits of continuous integration and continuous deployment. Include advantages over manual deployments and how code changes will be audited and accepted. | No |
| RC 2 | Conduct functional and non-functional testing for the application. Include unit, integration, and end-to-end tests with evidence that tests validate functional and non-functional requirements. | Yes |
| RC 3 | Implement security monitoring for the application. Include monitoring approach and tools used with evidence that monitoring is working. | Yes |
| RC 4 | Evaluate components of a deployment strategy for the application. Include the CI/CD pipeline and risks, tradeoffs, and rollback approach. | No |
| RC 5 | Create a release management process for the application. Include semantic versioning approach and a CI/CD pipeline that includes automated functional tests. | Yes |
