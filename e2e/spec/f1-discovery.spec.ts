// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-2 [RC 2]: Implement Playwright e2e tests for ingredient autocomplete
//                and match-classification display on the Discover page
//   Done: Test F1 (maps to US-1). Both tests drive the real UI, which calls
//   the API, which reads SQLite.
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect, type Page } from "@playwright/test";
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

  const ingredientInput = (page: Page) => page.getByPlaceholder("Type an ingredient…");
  const suggestion = (page: Page, name: string) =>
    page.getByTestId("suggestion").filter({ hasText: new RegExp(`^${name}$`) });
  const chip = (page: Page, name: string) =>
    page.getByTestId("selected-ingredient").filter({ has: page.getByRole("button", { name: `Remove ${name}` }) });
  const card = (page: Page, title: string) =>
    page.getByTestId("recipe-match").filter({ hasText: title });

  /** Types part of a name, picks the exact suggestion and waits for its chip. */
  async function addIngredient(page: Page, typed: string, name: string) {
    await ingredientInput(page).fill(typed);
    await suggestion(page, name).click();
    await expect(chip(page, name)).toBeVisible();
  }

  // TODO-2a: Verify that typing into the ingredient input shows autocomplete
  //          suggestions, and clicking a suggestion creates a selected chip.
  test("autocomplete suggests matching ingredients and selecting one creates a chip", async ({ page }) => {
    await ingredientInput(page).fill("egg");

    // Suggestions appear, and every suggestion contains what was typed
    await expect(suggestion(page, "eggs")).toBeVisible();
    for (const text of await page.getByTestId("suggestion").allTextContents()) {
      expect(text).toContain("egg");
    }

    // Choosing one creates a chip, clears the field and closes the list
    await suggestion(page, "eggs").click();
    await expect(chip(page, "eggs")).toBeVisible();
    await expect(page.getByTestId("selected-ingredient")).toHaveCount(1);
    await expect(ingredientInput(page)).toHaveValue("");
    await expect(page.getByTestId("suggestion")).toHaveCount(0);

    // An ingredient that is already selected is not suggested again
    const lookup = page.waitForResponse((r) => r.url().includes("/api/ingredients?q=egg"));
    await ingredientInput(page).fill("egg");
    await lookup;
    await expect(suggestion(page, "eggs")).toHaveCount(0);
  });

  // TODO-2b: Verify that match classifications (full/partial/none) update
  //          correctly as ingredients are added and removed. Adding all of a
  //          recipe's ingredients should produce a full match; removing one
  //          should drop it back to partial.
  test("match classifications update as ingredients are added and removed", async ({ page }, testInfo) => {
    // Before anything is selected, every recipe is a "no match"
    await expect(card(page, FULL_RECIPE).getByTitle("No match")).toBeVisible();

    await addIngredient(page, "egg", "eggs");
    await addIngredient(page, "butt", "butter");
    await addIngredient(page, "sal", "salt");

    // All of TestOmelette's ingredients: full match, nothing missing
    await expect(card(page, FULL_RECIPE).getByTitle("Full match")).toBeVisible();
    await expect(card(page, FULL_RECIPE).getByTestId("missing-ingredients")).toHaveCount(0);
    // Only eggs for TestPancakes: partial match, missing ingredients listed
    await expect(card(page, PARTIAL_RECIPE).getByTitle("Partial match")).toBeVisible();
    await expect(card(page, PARTIAL_RECIPE).getByTestId("missing-ingredients")).toHaveText("Missing: flour, milk");
    // None of TestFlatbread's ingredients: no match
    await expect(card(page, NONE_RECIPE).getByTitle("No match")).toBeVisible();

    // Full matches come first, then partial, then none
    const order = await page
      .getByTestId("recipe-match")
      .evaluateAll((cards) =>
        cards.map((c) => c.querySelector("[data-testid^='match-icon-']")!.getAttribute("data-testid"))
      );
    const rank = order.map((id) => ["match-icon-full", "match-icon-partial", "match-icon-none"].indexOf(id!));
    expect(rank[0]).toBe(0);
    expect(rank).toEqual([...rank].sort((a, b) => a - b));
    await testInfo.attach("discover-full-partial-none", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });

    // Removing salt drops TestOmelette back to a partial match missing salt
    await page.getByRole("button", { name: "Remove salt" }).click();
    await expect(chip(page, "salt")).toHaveCount(0);
    await expect(card(page, FULL_RECIPE).getByTitle("Partial match")).toBeVisible();
    await expect(card(page, FULL_RECIPE).getByTestId("missing-ingredients")).toHaveText("Missing: salt");

    // Removing the rest makes every recipe a "no match" again
    await page.getByRole("button", { name: "Remove eggs" }).click();
    await page.getByRole("button", { name: "Remove butter" }).click();
    await expect(page.getByTestId("selected-ingredient")).toHaveCount(0);
    await expect(card(page, FULL_RECIPE).getByTitle("No match")).toBeVisible();
    await expect(card(page, PARTIAL_RECIPE).getByTitle("No match")).toBeVisible();
  });
});
