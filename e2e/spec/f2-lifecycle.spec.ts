// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-3 [RC 2]: Implement a Playwright e2e test for the full recipe CRUD
//                lifecycle: create, edit, view details, and delete
//   Done: Test F2 (maps to US-2): create → edit → view → search → delete,
//   then confirm through the API and the Discover page that it is gone.
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect } from "@playwright/test";
import { createRecipe } from "./helpers.ts";

test.describe("F2 – Recipe Lifecycle (CRUD)", () => {
  // TODO-3: Test the complete recipe lifecycle through the UI — create a recipe
  //         with multi-step instructions, edit its title, view the detail page
  //         to confirm instructions were stored, then delete the recipe and
  //         verify it's gone.
  test("full lifecycle: create with multi-step instructions, edit title, view details, and delete", async ({ page }, testInfo) => {
    // Titles must not start with "Test": F1 deletes those before each test.
    const title = "E2E Saffron Risotto";
    const editedTitle = "E2E Saffron Risotto Deluxe";
    const ingredients = ["arborio rice", "saffron threads", "chicken stock", "parmesan"];
    const steps = ["Warm the stock with the saffron", "Toast the rice", "Add stock one ladle at a time", "Stir in parmesan"];

    const rows = page.getByTestId("recipe-row");
    const rowFor = (t: string) => rows.filter({ has: page.getByRole("cell", { name: t, exact: true }) });
    const modal = page.getByTestId("modal");

    // ── Create ──
    await createRecipe(page, { title, ingredients, instructions: steps });
    await expect(modal).toBeHidden();
    await expect(rowFor(title)).toBeVisible();
    await expect(rowFor(title).getByRole("cell").nth(2)).toHaveText(String(steps.length));

    // ── Edit the title ──
    await rowFor(title).getByRole("button", { name: "Edit" }).click();
    await expect(modal.getByLabel("Title")).toHaveValue(title);
    await modal.getByLabel("Title").fill(editedTitle);
    await modal.getByRole("button", { name: /save/i }).click();
    await expect(modal).toBeHidden();
    await expect(rowFor(editedTitle)).toBeVisible();
    await expect(rowFor(title)).toHaveCount(0);

    // ── View details: every step stored, in order ──
    await rowFor(editedTitle).getByRole("button", { name: "View" }).click();
    const detail = page.getByRole("heading", { name: editedTitle, level: 2 }).locator("..");
    await expect(detail.locator("ol > li")).toHaveText(steps);
    await expect(detail.locator("ul > li")).toHaveText([...ingredients].sort());
    await testInfo.attach("recipe-detail", { body: await page.screenshot(), contentType: "image/png" });
    await detail.getByRole("button", { name: "Close" }).click();

    // ── Search by ingredient and by title ──
    const search = page.getByPlaceholder("Search recipes or ingredients…");
    await search.fill("saffron");
    await expect(rows).toHaveCount(1);
    await expect(rowFor(editedTitle)).toBeVisible();
    await search.fill("DELUXE");
    await expect(rows).toHaveCount(1);
    await expect(rowFor(editedTitle)).toBeVisible();

    const found = (await (await page.request.get("/api/recipes?q=saffron")).json()) as { id: number }[];
    expect(found).toHaveLength(1);
    const id = found[0].id;

    // ── Delete ──
    await rowFor(editedTitle).getByRole("button", { name: "Delete" }).click();
    await expect(rowFor(editedTitle)).toHaveCount(0);
    await expect(page.getByText("No recipes found.")).toBeVisible();

    // Gone from every listing and search result, not just this page
    await search.fill("");
    await expect(rows.first()).toBeVisible();
    await expect(rowFor(editedTitle)).toHaveCount(0);
    expect((await page.request.get(`/api/recipes/${id}`)).status()).toBe(404);
    expect(await (await page.request.get("/api/recipes?q=saffron")).json()).toEqual([]);
    await page.goto("/discover");
    await expect(page.getByTestId("recipe-match").first()).toBeVisible();
    await expect(page.getByTestId("recipe-match").filter({ hasText: editedTitle })).toHaveCount(0);
  });

  test("an incomplete recipe is rejected with a clear error message", async ({ page }) => {
    await page.goto("/recipes");
    await page.getByRole("button", { name: /add recipe/i }).click();
    const modal = page.getByTestId("modal");
    await modal.getByLabel("Title").fill("E2E Half-Finished Chili");
    await modal.getByLabel("Ingredients").fill("beans, tomato");
    await modal.getByRole("button", { name: /save/i }).click();

    await expect(modal.getByRole("alert")).toHaveText("At least one instruction is required");
    await expect(modal.getByLabel("Instructions")).toHaveAttribute("aria-invalid", "true");
    await expect(modal).toBeVisible();

    // Fixing the problem lets the same form save
    await modal.getByLabel("Instructions").fill("Simmer for an hour");
    await modal.getByRole("button", { name: /save/i }).click();
    await expect(modal).toBeHidden();
    await expect(page.getByTestId("recipe-row").filter({ hasText: "E2E Half-Finished Chili" })).toBeVisible();
  });
});
