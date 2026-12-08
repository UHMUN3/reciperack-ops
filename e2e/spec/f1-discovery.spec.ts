// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-2 [RC 2]: Implement Playwright e2e tests for ingredient autocomplete
//                and match-classification display on the Discover page
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect } from "@playwright/test";
import { createRecipeViaApi } from "./helpers.ts";

const FULL_RECIPE = "TestOmelette";
const PARTIAL_RECIPE = "TestPancakes";
const NONE_RECIPE = "TestFlatbread";

test.describe("F1 – Ingredient Discovery", () => {
  test.beforeEach(async ({ page }) => {
    // Clean up test recipes from previous tests to avoid duplicates
    const res = await page.request.get("/api/recipes");
    const all = (await res.json()) as { id: number; title: string }[];
    for (const r of all) {
      if (r.title.startsWith("Test")) {
        await page.request.delete(`/api/recipes/${r.id}`);
      }
    }

    await createRecipeViaApi(page, {
      title: FULL_RECIPE,
      ingredients: ["eggs", "butter", "salt"],
      instructions: ["Beat eggs", "Melt butter", "Cook omelette"],
    });
    await createRecipeViaApi(page, {
      title: PARTIAL_RECIPE,
      ingredients: ["eggs", "flour", "milk"],
      instructions: ["Mix ingredients", "Cook on griddle"],
    });
    await createRecipeViaApi(page, {
      title: NONE_RECIPE,
      ingredients: ["flour", "water", "yeast"],
      instructions: ["Mix", "Knead", "Bake"],
    });
    await page.goto("/discover");
  });

  // ─── Locator Hints ──────────────────────────────────────────────────────────
  // Playwright offers many ways to find elements. Prefer semantic locators that
  // reflect how a user sees the page:
  //
  //   page.getByPlaceholder(...)       — match by placeholder text
  //   page.getByRole("button", { name: /.../ })  — match by accessible role + name
  //   page.getByTitle(...)             — match by title attribute
  //   locator.filter({ hasText: "..." }) — narrow a locator by visible text
  //
  // Use getByTestId() only when no semantic alternative exists.
  //
  // Read frontend/src/components/Discover.tsx to see which attributes each
  // element exposes (placeholder, aria-label, title, data-testid). Understanding
  // the component source is part of writing good e2e tests.
  // ────────────────────────────────────────────────────────────────────────────

  // TODO-2a: Verify that typing into the ingredient input shows autocomplete
  //          suggestions, and clicking a suggestion creates a selected chip.
  test("autocomplete suggests matching ingredients and selecting one creates a chip", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });

  // TODO-2b: Verify that match classifications (full/partial/none) update
  //          correctly as ingredients are added and removed. Adding all of a
  //          recipe's ingredients should produce a full match; removing one
  //          should drop it back to partial.
  test("match classifications update as ingredients are added and removed", async ({ page }) => {
    throw new Error("TODO — implement this test");
  });
});
