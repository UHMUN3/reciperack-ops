// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-4 [RC 2]: Implement a Playwright e2e test verifying the discover
//                endpoint responds within 1000ms after seeding recipes
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect } from "@playwright/test";
import { createRecipeViaApi } from "./helpers.ts";

test.describe("NF1 – Performance", () => {
  // TODO-4: Seed at least 20 recipes via the API, then time a GET request to
  //         the discover endpoint and assert it responds in under 1000ms.
  test("GET /api/discover responds within 1000ms with many recipes in DB", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });
});
