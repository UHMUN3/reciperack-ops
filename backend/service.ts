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
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function normalizeIngredient(name: string): string {
  return name.trim().toLowerCase();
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

export function createRecipe(
  db: DB,
  data: { title: string; ingredients: string[]; instructions: string[] }
): Recipe {
  if (!data.title.trim()) throw new Error("Title is required");
  if (!data.ingredients.length) throw new Error("At least one ingredient is required");
  if (!data.instructions.length) throw new Error("At least one instruction is required");

  const result = db
    .prepare("INSERT INTO recipes (title, instructions) VALUES (?, ?)")
    .run(data.title.trim(), JSON.stringify(data.instructions));

  const recipeId = result.lastInsertRowid as number;

  for (const ingName of data.ingredients) {
    if (!ingName.trim()) continue;
    const ingId = upsertIngredient(db, ingName);
    db.prepare("INSERT OR IGNORE INTO recipe_ingredients (recipe_id, ingredient_id) VALUES (?, ?)").run(recipeId, ingId);
  }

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

export function updateRecipe(
  db: DB,
  id: number,
  data: { title: string; ingredients: string[]; instructions: string[] }
): Recipe {
  db.prepare("UPDATE recipes SET title = ?, instructions = ? WHERE id = ?").run(
    data.title.trim(),
    JSON.stringify(data.instructions),
    id
  );

  // Clear and re-insert ingredients
  db.prepare("DELETE FROM recipe_ingredients WHERE recipe_id = ?").run(id);
  for (const ingName of data.ingredients) {
    if (!ingName.trim()) continue;
    const ingId = upsertIngredient(db, ingName);
    db.prepare("INSERT OR IGNORE INTO recipe_ingredients (recipe_id, ingredient_id) VALUES (?, ?)").run(id, ingId);
  }

  return getRecipe(db, id)!;
}

export function deleteRecipe(db: DB, id: number): void {
  db.prepare("DELETE FROM recipes WHERE id = ?").run(id);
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
    return all.map((r) => ({ ...r, match: "none" as MatchType }));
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

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    instructions: parseInstructions(row.instructions),
    ingredients: getRecipeIngredients(db, row.id),
    match: row.match,
  }));
}
