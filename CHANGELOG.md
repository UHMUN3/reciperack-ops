# Changelog

All notable changes to RecipeRack are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html):

- **MAJOR** for breaking changes to the API, the stored data or deployment;
- **MINOR** for new backward-compatible features or endpoints;
- **PATCH** for backward-compatible bug fixes.

## [Unreleased]

## [1.1.0] - 2026-12-07

### Added
- `GET /api/health` reports the running version, database status and
  uptime, and answers 503 when the database is unavailable. It is exempt
  from rate limiting so load balancers and uptime monitors can poll it.
- The release smoke test checks that the bundle reports its own version
  as healthy, and NF1 times the new endpoint.

### Changed
- The security report prints each alert's first request id on its own
  line so it fits a 100-column terminal.

## [1.0.0] - 2026-12-07

First operationalized release of the existing RecipeRack application.

### Added
- Automated tests: 32 unit tests, 12 integration tests over HTTP and 19
  Playwright end-to-end tests covering US-1, US-2, NFR-1 and NFR-2.
- Security monitoring: helmet security headers, per-IP rate limiting,
  request ids, structured JSON request, security and audit logs, and a
  security report with alert rules (`npm run monitor:report`).
- CI pipeline (GitHub Actions) with backend tests, frontend build,
  dependency audit and end-to-end tests as required checks on `main`.
- Release pipeline: a `vX.Y.Z` tag builds, smoke-tests and publishes a
  bundle; Dependabot keeps dependencies current.
- Discover lists the missing ingredients of partial matches.
- The recipe form validates input before calling the API.

### Fixed
- A whitespace-only title returned 500 with a stack trace on create and
  saved an empty title on update; both now return 400.
- Updating a missing recipe returned 500; updating or deleting one now
  returns 404.
- Malformed JSON returned an HTML stack trace; every error is now JSON.
- Recipes with only blank ingredient names were saved and then vanished
  from Discover; they are now rejected.
- Repeated `q` parameters and invalid `ingredientIds` caused 500s or were
  silently ignored; both return 400.

[Unreleased]: https://github.com/UHMUN3/reciperack-ops/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/UHMUN3/reciperack-ops/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/UHMUN3/reciperack-ops/releases/tag/v1.0.0
