// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-5 [RC 2]: Implement Playwright e2e tests verifying the API returns
//                proper HTTP error responses for invalid input
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect } from "@playwright/test";

test.describe("NF2 – Input Validation", () => {
  // TODO-5a: Verify POST /api/recipes with an empty title returns 400
  //          and an error mentioning "title".
  test("POST /api/recipes with missing title returns 400", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });

  // TODO-5b: Verify POST /api/recipes with an empty ingredients array returns 400
  //          and an error mentioning "ingredient".
  test("POST /api/recipes with missing ingredients returns 400", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });

  // TODO-5c: Verify POST /api/recipes with an empty instructions array returns 400
  //          and an error mentioning "instruction".
  test("POST /api/recipes with missing instructions returns 400", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });

  // TODO-5d: Verify POST /api/recipes with no body returns 400.
  test("POST /api/recipes with no body returns 400", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });

  // TODO-5e: Verify GET /api/recipes/:id with a non-existent id returns 404.
  test("GET /api/recipes/:id with non-existent id returns 404", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });
});
