import type { DB } from "./db.ts";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Ingredient {
  id: number;
  name: string;
}

export interface Recipe {
  id: number;
  title: string;
  instructions: string[];
  ingredients: Ingredient[];
}

export type MatchType = "full" | "partial" | "none";

export interface RecipeMatch extends Recipe {
  match: MatchType;
  /** Recipe ingredients the user has not selected (empty for a full match). */
  missing: Ingredient[];
}

export interface RecipeInput {
  title: string;
  ingredients: string[];
  instructions: string[];
}

// ─── Errors and limits ───────────────────────────────────────────────────────

/** Bad input from the caller: the API answers 400 with the message. */
export class ValidationError extends Error {
  override name = "ValidationError";
  /** Which input fields were rejected (logged by the API, never their values). */
  fields: string[];
  constructor(message: string, fields: string[] = []) {
    super(message);
    this.fields = fields;
  }
}

/** The requested recipe does not exist: the API answers 404. */
export class NotFoundError extends Error {
  override name = "NotFoundError";
}

export const LIMITS = {
  titleMax: 200,
  ingredientNameMax: 100,
  instructionMax: 2000,
  listMax: 100,
} as const;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function normalizeIngredient(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Trims every field, drops blank list entries and enforces the domain rules.
 * Throws a ValidationError that lists every problem at once.
 */
export function normalizeRecipeInput(data: RecipeInput): RecipeInput {
  const title = data.title.trim();
  const ingredients = data.ingredients.map((s) => s.trim()).filter(Boolean);
  const instructions = data.instructions.map((s) => s.trim()).filter(Boolean);

  const problems: [field: string, message: string][] = [];
  if (!title) problems.push(["title", "Title is required"]);
  if (title.length > LIMITS.titleMax) problems.push(["title", `Title must be ${LIMITS.titleMax} characters or fewer`]);
  if (!ingredients.length) problems.push(["ingredients", "At least one ingredient is required"]);
  if (ingredients.length > LIMITS.listMax)
    problems.push(["ingredients", `A recipe can have at most ${LIMITS.listMax} ingredients`]);
  if (ingredients.some((s) => s.length > LIMITS.ingredientNameMax))
    problems.push(["ingredients", `Ingredient names must be ${LIMITS.ingredientNameMax} characters or fewer`]);
  if (!instructions.length) problems.push(["instructions", "At least one instruction is required"]);
  if (instructions.length > LIMITS.listMax)
    problems.push(["instructions", `A recipe can have at most ${LIMITS.listMax} steps`]);
  if (instructions.some((s) => s.length > LIMITS.instructionMax))
    problems.push(["instructions", `Each step must be ${LIMITS.instructionMax} characters or fewer`]);

  if (problems.length) {
    throw new ValidationError(
      problems.map(([, message]) => message).join("; "),
      [...new Set(problems.map(([field]) => field))]
    );
  }
  return { title, ingredients, instructions };
}

function parseInstructions(raw: string): string[] {
  return JSON.parse(raw) as string[];
}

function getRecipeIngredients(db: DB, recipeId: number): Ingredient[] {
  return db
    .prepare(
      `SELECT i.id, i.name
       FROM ingredients i
       JOIN recipe_ingredients ri ON ri.ingredient_id = i.id
       WHERE ri.recipe_id = ?
       ORDER BY i.name`
    )
    .all(recipeId) as Ingredient[];
}

function upsertIngredient(db: DB, name: string): number {
  const normalized = normalizeIngredient(name);
  db.prepare("INSERT OR IGNORE INTO ingredients (name) VALUES (?)").run(normalized);
  const row = db.prepare("SELECT id FROM ingredients WHERE name = ?").get(normalized) as { id: number };
  return row.id;
}

// ─── Recipes ─────────────────────────────────────────────────────────────────

function linkIngredients(db: DB, recipeId: number, names: string[]): void {
  const link = db.prepare("INSERT OR IGNORE INTO recipe_ingredients (recipe_id, ingredient_id) VALUES (?, ?)");
  for (const name of names) link.run(recipeId, upsertIngredient(db, name));
}

export function createRecipe(db: DB, input: RecipeInput): Recipe {
  const data = normalizeRecipeInput(input);

  // One transaction: a failure part-way leaves no half-written recipe behind.
  const recipeId = db.transaction(() => {
    const result = db
      .prepare("INSERT INTO recipes (title, instructions) VALUES (?, ?)")
      .run(data.title, JSON.stringify(data.instructions));
    const id = Number(result.lastInsertRowid);
    linkIngredients(db, id, data.ingredients);
    return id;
  })();

  return getRecipe(db, recipeId)!;
}

export function getRecipe(db: DB, id: number): Recipe | null {
  const row = db.prepare("SELECT id, title, instructions FROM recipes WHERE id = ?").get(id) as
    | { id: number; title: string; instructions: string }
    | undefined;

  if (!row) return null;

  return {
    id: row.id,
    title: row.title,
    instructions: parseInstructions(row.instructions),
    ingredients: getRecipeIngredients(db, row.id),
  };
}

export function listRecipes(db: DB): Recipe[] {
  const rows = db.prepare("SELECT id, title, instructions FROM recipes ORDER BY title").all() as Array<{
    id: number;
    title: string;
    instructions: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    instructions: parseInstructions(row.instructions),
    ingredients: getRecipeIngredients(db, row.id),
  }));
}

export function searchRecipes(db: DB, q: string): Recipe[] {
  if (!q || !q.trim()) return listRecipes(db);

  const like = `%${q.trim().toLowerCase()}%`;
  const rows = db
    .prepare(
      `SELECT DISTINCT r.id, r.title, r.instructions
       FROM recipes r
       LEFT JOIN recipe_ingredients ri ON ri.recipe_id = r.id
       LEFT JOIN ingredients i ON i.id = ri.ingredient_id
       WHERE LOWER(r.title) LIKE ?
          OR LOWER(i.name) LIKE ?
       ORDER BY r.title`
    )
    .all(like, like) as Array<{ id: number; title: string; instructions: string }>;

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    instructions: parseInstructions(row.instructions),
    ingredients: getRecipeIngredients(db, row.id),
  }));
}

export function updateRecipe(db: DB, id: number, input: RecipeInput): Recipe {
  const data = normalizeRecipeInput(input);

  db.transaction(() => {
    const result = db
      .prepare("UPDATE recipes SET title = ?, instructions = ? WHERE id = ?")
      .run(data.title, JSON.stringify(data.instructions), id);
    if (result.changes === 0) throw new NotFoundError("Recipe not found");

    // Clear and re-insert ingredients
    db.prepare("DELETE FROM recipe_ingredients WHERE recipe_id = ?").run(id);
    linkIngredients(db, id, data.ingredients);
  })();

  return getRecipe(db, id)!;
}

/** Returns true when a recipe was deleted, false when the id did not exist. */
export function deleteRecipe(db: DB, id: number): boolean {
  return db.prepare("DELETE FROM recipes WHERE id = ?").run(id).changes > 0;
}

// ─── Ingredients ─────────────────────────────────────────────────────────────

export function listIngredients(db: DB, q: string): Ingredient[] {
  if (!q || !q.trim()) {
    return db.prepare("SELECT id, name FROM ingredients ORDER BY name").all() as Ingredient[];
  }
  const like = `%${q.trim().toLowerCase()}%`;
  return db
    .prepare("SELECT id, name FROM ingredients WHERE name LIKE ? ORDER BY name")
    .all(like) as Ingredient[];
}

// ─── Discover / Match ─────────────────────────────────────────────────────────

export function matchRecipes(db: DB, ingredientIds: number[]): RecipeMatch[] {
  if (ingredientIds.length === 0) {
    const all = listRecipes(db);
    return all.map((r) => ({ ...r, match: "none" as MatchType, missing: r.ingredients }));
  }

  const placeholders = ingredientIds.map(() => "?").join(",");

  const rows = db
    .prepare(
      `WITH user_ings AS (
         SELECT ingredient_id FROM recipe_ingredients WHERE ingredient_id IN (${placeholders})
       ),
       recipe_totals AS (
         SELECT recipe_id, COUNT(*) AS total FROM recipe_ingredients GROUP BY recipe_id
       ),
       recipe_matches AS (
         SELECT ri.recipe_id, COUNT(*) AS matched
         FROM recipe_ingredients ri
         WHERE ri.ingredient_id IN (${placeholders})
         GROUP BY ri.recipe_id
       )
       SELECT
         r.id,
         r.title,
         r.instructions,
         COALESCE(rm.matched, 0) AS matched,
         rt.total,
         CASE
           WHEN COALESCE(rm.matched, 0) = rt.total THEN 'full'
           WHEN COALESCE(rm.matched, 0) > 0 THEN 'partial'
           ELSE 'none'
         END AS match
       FROM recipes r
       JOIN recipe_totals rt ON rt.recipe_id = r.id
       LEFT JOIN recipe_matches rm ON rm.recipe_id = r.id
       ORDER BY
         CASE
           WHEN COALESCE(rm.matched, 0) = rt.total THEN 0
           WHEN COALESCE(rm.matched, 0) > 0 THEN 1
           ELSE 2
         END,
         r.title`
    )
    .all(...ingredientIds, ...ingredientIds) as Array<{
      id: number;
      title: string;
      instructions: string;
      matched: number;
      total: number;
      match: MatchType;
    }>;

  const have = new Set(ingredientIds);
  return rows.map((row) => {
    const ingredients = getRecipeIngredients(db, row.id);
    return {
      id: row.id,
      title: row.title,
      instructions: parseInstructions(row.instructions),
      ingredients,
      match: row.match,
      missing: ingredients.filter((i) => !have.has(i.id)),
    };
  });
}
