# Recipe Rack — Test Suite

**Course:** CS 650 - Project Two

> **Open this folder in VS Code** using **File > Open Folder** and select the `project-two-recipe-rack` directory. This gives you the full project structure in the sidebar. To read this README with formatting, right-click the file and choose **Open Preview**.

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

## Database

The database (`backend/reciperack.db`) is created and seeded during first-time setup. It persists across server restarts.

To reset the database to its original state, delete the file and re-seed:

```bash
cd backend && rm -f reciperack.db && node seed.ts
```

## Running the Tests

```bash
# Backend unit tests
cd backend && npm test

# E2E tests (stop your dev servers first — Playwright starts its own)
cd e2e && npm install && npx playwright install --with-deps chromium && npx playwright test
```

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

## Assignment Tasks

| # | Task | File | RC |
|---|------|------|----|
| TODO-1 | Implement 5 unit tests covering recipe creation, validation, search, and match classification in the service test file | `backend/tests/service.test.ts` | RC 2 |
| TODO-2 | Implement Playwright e2e tests for ingredient autocomplete and match-classification display on the Discover page | `e2e/spec/f1-discovery.spec.ts` | RC 2 |
| TODO-3 | Implement a Playwright e2e test for the full recipe CRUD lifecycle: create, edit, view details, and delete | `e2e/spec/f2-lifecycle.spec.ts` | RC 2 |
| TODO-4 | Implement a Playwright e2e test verifying the discover endpoint responds within 1000ms with 500 recipes | `e2e/spec/nf1-performance.spec.ts` | RC 2 |
| TODO-5 | Implement Playwright e2e tests verifying the API returns proper HTTP error responses for invalid input | `e2e/spec/nf2-validation.spec.ts` | RC 2 |
| TODO-6 | Implement security monitoring middleware (e.g. helmet, rate limiting, request logging) in the backend | `backend/server.ts` | RC 3 |
| TODO-7 | Configure the CI/CD pipeline to run unit tests and Playwright e2e tests on push and pull request | `.github/workflows/ci.yml` | RC 5 |

## Rubric Criteria

| RC | Description | Coding |
|----|-------------|--------|
| RC 1 | Explain the benefits of continuous integration and continuous deployment. Include advantages over manual deployments and how code changes will be audited and accepted. | No |
| RC 2 | Conduct functional and non-functional testing for the application. Include unit, integration, and end-to-end tests with evidence that tests validate functional and non-functional requirements. | Yes |
| RC 3 | Implement security monitoring for the application. Include monitoring approach and tools used with evidence that monitoring is working. | Yes |
| RC 4 | Evaluate components of a deployment strategy for the application. Include the CI/CD pipeline and risks, tradeoffs, and rollback approach. | No |
| RC 5 | Create a release management process for the application. Include semantic versioning approach and a CI/CD pipeline that includes automated functional tests. | Yes |
