import type { Page } from "@playwright/test";

export interface RecipeInput {
  title: string;
  ingredients: string[];
  instructions: string[];
}

/**
 * Creates a recipe via the UI and leaves the page on /recipes with the new row visible.
 */
export async function createRecipe(page: Page, recipe: RecipeInput): Promise<void> {
  await page.goto("/recipes");
  await page.getByRole("button", { name: /add recipe/i }).click();
  const modal = page.getByTestId("modal");
  await modal.getByLabel("Title").fill(recipe.title);
  await modal.getByLabel("Ingredients").fill(recipe.ingredients.join(", "));
  await modal.getByLabel("Instructions").fill(recipe.instructions.join("\n"));
  await modal.getByRole("button", { name: /save/i }).click();
}

/**
 * Creates a recipe directly via the API (faster, for setup in perf tests).
 */
export async function createRecipeViaApi(
  page: Page,
  recipe: RecipeInput
): Promise<number> {
  const response = await page.request.post("/api/recipes", {
    data: recipe,
  });
  const body = await response.json() as { id: number };
  return body.id;
}
