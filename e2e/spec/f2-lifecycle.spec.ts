// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-3 [RC 2]: Implement a Playwright e2e test for the full recipe CRUD
//                lifecycle: create, edit, view details, and delete
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect } from "@playwright/test";

test.describe("F2 – Recipe Lifecycle (CRUD)", () => {
  // TODO-3: Test the complete recipe lifecycle through the UI — create a recipe
  //         with multi-step instructions, edit its title, view the detail page
  //         to confirm instructions were stored, then delete the recipe and
  //         verify it's gone.
  test("full lifecycle: create with multi-step instructions, edit title, view details, and delete", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });
});
