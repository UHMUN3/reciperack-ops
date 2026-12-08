// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-1 [RC 2]: Implement 5 unit tests covering recipe creation, validation,
//                search, and match classification
// ─────────────────────────────────────────────────────────────────────────────

import { describe, it, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { openDb, applySchema, type DB } from "../db.ts";
import {
  createRecipe,
  getRecipe,
  listRecipes,
  searchRecipes,
  updateRecipe,
  deleteRecipe,
  listIngredients,
  matchRecipes,
} from "../service.ts";

function freshDb(): DB {
  const db = openDb(":memory:");
  applySchema(db);
  return db;
}

// ─── Recipes ─────────────────────────────────────────────────────────────────

describe("createRecipe", () => {
  let db: DB;
  before(() => { db = freshDb(); });

  // TODO-1a: Verify that creating a recipe returns the correct title, a positive id,
  //          the expected instructions, and the right number of ingredients.
  it("creates a recipe and returns it with ingredients", () => {
    const r = createRecipe(db, {
      title: "Garlic Bread",
      ingredients: ["bread", "butter", "garlic"],
      instructions: ["Mix butter and garlic", "Spread on bread", "Bake 10 minutes"],
    });
    assert.equal(r.title, "Garlic Bread");
    assert.ok(Number.isInteger(r.id) && r.id > 0, `expected a positive id, got ${r.id}`);
    assert.deepEqual(r.instructions, ["Mix butter and garlic", "Spread on bread", "Bake 10 minutes"]);
    assert.equal(r.ingredients.length, 3);
    assert.deepEqual(r.ingredients.map((i) => i.name).sort(), ["bread", "butter", "garlic"]);
  });

  it("normalizes ingredient names to lowercase-trimmed", () => {
    const r = createRecipe(db, {
      title: "Salad",
      ingredients: ["  Lettuce  ", "TOMATO"],
      instructions: ["Toss"],
    });
    assert.ok(r.ingredients.every((i) => i.name === i.name.toLowerCase().trim()));
  });

  it("reuses existing ingredient rows instead of duplicating", () => {
    createRecipe(db, {
      title: "Toast A",
      ingredients: ["bread"],
      instructions: ["Toast it"],
    });
    createRecipe(db, {
      title: "Toast B",
      ingredients: ["bread"],
      instructions: ["Toast it too"],
    });
    const allIngredients = db.prepare("SELECT * FROM ingredients WHERE name = 'bread'").all();
    assert.equal(allIngredients.length, 1);
  });

  // TODO-1b: Verify that createRecipe throws an error when given an empty title.
  it("throws when title is missing", () => {
    assert.throws(
      () => createRecipe(db, { title: "", ingredients: ["flour"], instructions: ["mix"] }),
      /title/i
    );
  });

  it("throws when ingredients are empty", () => {
    assert.throws(
      () => createRecipe(db, { title: "Empty", ingredients: [], instructions: ["do nothing"] }),
      /ingredient/i
    );
  });

  it("throws when instructions are empty", () => {
    assert.throws(
      () => createRecipe(db, { title: "NoSteps", ingredients: ["flour"], instructions: [] }),
      /instruction/i
    );
  });
});

describe("getRecipe", () => {
  let db: DB;
  before(() => { db = freshDb(); });

  it("returns the recipe with ingredients", () => {
    const created = createRecipe(db, {
      title: "Omelette",
      ingredients: ["eggs", "butter"],
      instructions: ["Beat eggs", "Cook in butter"],
    });
    const found = getRecipe(db, created.id);
    assert.ok(found);
    assert.equal(found.title, "Omelette");
    assert.equal(found.ingredients.length, 2);
  });

  it("returns null for unknown id", () => {
    const found = getRecipe(db, 99999);
    assert.equal(found, null);
  });
});

describe("listRecipes", () => {
  let db: DB;
  before(() => {
    db = freshDb();
    createRecipe(db, { title: "Alpha", ingredients: ["a"], instructions: ["step"] });
    createRecipe(db, { title: "Beta", ingredients: ["b"], instructions: ["step"] });
  });

  it("returns all recipes", () => {
    const recipes = listRecipes(db);
    assert.ok(recipes.length >= 2);
  });
});

describe("searchRecipes", () => {
  let db: DB;
  before(() => {
    db = freshDb();
    createRecipe(db, { title: "Chocolate Cake", ingredients: ["chocolate", "flour", "sugar"], instructions: ["mix", "bake"] });
    createRecipe(db, { title: "Vanilla Cupcakes", ingredients: ["vanilla", "flour", "eggs"], instructions: ["mix", "bake"] });
    createRecipe(db, { title: "Pancakes", ingredients: ["flour", "milk", "eggs"], instructions: ["mix", "cook"] });
  });

  it("returns all recipes when no query given", () => {
    const results = searchRecipes(db, "");
    assert.ok(results.length >= 3);
  });

  // TODO-1c: Verify that searchRecipes filters by title in a case-insensitive way,
  //          returning only matching recipes.
  //          Hint: choose a search term that uniquely matches one recipe title
  //          without accidentally matching others (e.g. "cake" appears in "Pancakes" too).
  it("filters by title (case-insensitive)", () => {
    // "cUpCaKeS" appears only in the title "Vanilla Cupcakes" (not in "Pancakes"
    // and not in any ingredient name), so exactly one recipe should come back.
    const results = searchRecipes(db, "cUpCaKeS");
    assert.equal(results.length, 1);
    assert.equal(results[0].title, "Vanilla Cupcakes");
  });

  it("filters by ingredient name", () => {
    const results = searchRecipes(db, "vanilla");
    assert.ok(results.some((r) => r.title === "Vanilla Cupcakes"));
    assert.equal(results.filter((r) => r.title === "Chocolate Cake").length, 0);
  });
});

describe("updateRecipe", () => {
  let db: DB;
  before(() => { db = freshDb(); });

  it("updates title, ingredients, and instructions", () => {
    const created = createRecipe(db, {
      title: "Old Title",
      ingredients: ["water"],
      instructions: ["drink"],
    });
    const updated = updateRecipe(db, created.id, {
      title: "New Title",
      ingredients: ["juice"],
      instructions: ["pour", "drink"],
    });
    assert.equal(updated.title, "New Title");
    assert.equal(updated.ingredients.length, 1);
    assert.equal(updated.ingredients[0].name, "juice");
    assert.deepEqual(updated.instructions, ["pour", "drink"]);
  });

  it("clears old ingredients when updating", () => {
    const r = createRecipe(db, {
      title: "Burger",
      ingredients: ["beef", "bun", "lettuce"],
      instructions: ["grill", "assemble"],
    });
    const updated = updateRecipe(db, r.id, {
      title: "Burger",
      ingredients: ["beef", "bun"],
      instructions: ["grill", "assemble"],
    });
    assert.equal(updated.ingredients.length, 2);
    assert.ok(!updated.ingredients.some((i) => i.name === "lettuce"));
  });
});

describe("deleteRecipe", () => {
  let db: DB;
  before(() => { db = freshDb(); });

  it("removes the recipe", () => {
    const r = createRecipe(db, { title: "Temp", ingredients: ["x"], instructions: ["y"] });
    deleteRecipe(db, r.id);
    assert.equal(getRecipe(db, r.id), null);
  });
});

// ─── Ingredients ─────────────────────────────────────────────────────────────

describe("listIngredients", () => {
  let db: DB;
  before(() => {
    db = freshDb();
    createRecipe(db, { title: "R1", ingredients: ["apple", "banana", "cherry"], instructions: ["eat"] });
  });

  it("lists all ingredients when no query", () => {
    const list = listIngredients(db, "");
    assert.ok(list.length >= 3);
  });

  it("filters by prefix (case-insensitive)", () => {
    const list = listIngredients(db, "ban");
    assert.ok(list.some((i) => i.name === "banana"));
    assert.ok(!list.some((i) => i.name === "apple"));
  });

  it("returns empty array when no match", () => {
    const list = listIngredients(db, "zzzzzz");
    assert.equal(list.length, 0);
  });
});

// ─── matchRecipes ─────────────────────────────────────────────────────────────

describe("matchRecipes", () => {
  let db: DB;
  let eggsId: number;
  let butterId: number;
  let flourId: number;

  before(() => {
    db = freshDb();
    const omelette = createRecipe(db, {
      title: "Omelette",
      ingredients: ["eggs", "butter"],
      instructions: ["beat eggs", "cook"],
    });
    createRecipe(db, {
      title: "Pancakes",
      ingredients: ["eggs", "flour", "milk"],
      instructions: ["mix", "cook"],
    });
    createRecipe(db, {
      title: "Bread",
      ingredients: ["flour", "water", "yeast"],
      instructions: ["mix", "bake"],
    });

    const eggsRow = db.prepare("SELECT id FROM ingredients WHERE name = 'eggs'").get() as { id: number };
    const butterRow = db.prepare("SELECT id FROM ingredients WHERE name = 'butter'").get() as { id: number };
    const flourRow = db.prepare("SELECT id FROM ingredients WHERE name = 'flour'").get() as { id: number };
    eggsId = eggsRow.id;
    butterId = butterRow.id;
    flourId = flourRow.id;
    void omelette;
  });

  // TODO-1d: Verify that matchRecipes classifies a recipe as "full" when
  //          the user has all of its ingredients.
  it("classifies full match when user has all ingredients", () => {
    const results = matchRecipes(db, [eggsId, butterId]);
    const omelette = results.find((r) => r.title === "Omelette");
    assert.ok(omelette);
    assert.equal(omelette.match, "full");
  });

  it("classifies partial match when user has some ingredients", () => {
    const results = matchRecipes(db, [eggsId]);
    const pancakes = results.find((r) => r.title === "Pancakes");
    assert.ok(pancakes);
    assert.equal(pancakes.match, "partial");
  });

  it("classifies none when user has no matching ingredients", () => {
    const results = matchRecipes(db, [eggsId, butterId]);
    const bread = results.find((r) => r.title === "Bread");
    assert.ok(bread);
    assert.equal(bread.match, "none");
  });

  // TODO-1e: Verify that matchRecipes returns results sorted so that full matches
  //          come before partial, and partial before none.
  it("orders full before partial before none", () => {
    // eggs + butter: Omelette is full, Pancakes is partial (eggs), Bread is none.
    const results = matchRecipes(db, [eggsId, butterId]);
    const rank = { full: 0, partial: 1, none: 2 } as const;
    const ranks = results.map((r) => rank[r.match]);
    for (let i = 1; i < ranks.length; i++) {
      assert.ok(ranks[i - 1] <= ranks[i], `result ${i} (${results[i].title}) is out of order`);
    }
    assert.deepEqual(results.map((r) => r.title), ["Omelette", "Pancakes", "Bread"]);
  });

  it("returns all recipes when no ingredientIds given", () => {
    const results = matchRecipes(db, []);
    assert.ok(results.length >= 3);
    assert.ok(results.every((r) => r.match === "none"));
  });

  it("handles 500-recipe dataset in reasonable time (NFR-1 proxy)", () => {
    const largeDb = freshDb();
    const ingredientNames = Array.from({ length: 50 }, (_, i) => `ingredient_${i}`);
    for (let i = 0; i < 500; i++) {
      const ings = ingredientNames.slice(i % 10, (i % 10) + 3);
      createRecipe(largeDb, {
        title: `Recipe ${i}`,
        ingredients: ings,
        instructions: [`step ${i}`],
      });
    }
    const firstIngRow = largeDb.prepare("SELECT id FROM ingredients LIMIT 1").get() as { id: number };
    const start = Date.now();
    const results = matchRecipes(largeDb, [firstIngRow.id]);
    const elapsed = Date.now() - start;
    assert.ok(results.length === 500, `Expected 500 results, got ${results.length}`);
    assert.ok(elapsed < 1000, `matchRecipes took ${elapsed}ms, expected < 1000ms`);
  });
});

// ─── Regression tests for defects found while probing the starter API ────────
// Each test below failed against the starter code and documents a fix that
// keeps the service in line with US-1, US-2 and NFR-2.

describe("input validation (regressions)", () => {
  let db: DB;
  before(() => { db = freshDb(); });

  it("rejects a whitespace-only title", () => {
    assert.throws(
      () => createRecipe(db, { title: "   ", ingredients: ["flour"], instructions: ["mix"] }),
      { name: "ValidationError", message: /title/i }
    );
  });

  it("rejects a recipe whose ingredient names are all blank", () => {
    assert.throws(
      () => createRecipe(db, { title: "Ghost", ingredients: ["  ", ""], instructions: ["mix"] }),
      { name: "ValidationError", message: /ingredient/i }
    );
    assert.equal(searchRecipes(db, "ghost").length, 0, "nothing should be stored");
  });

  it("trims instruction steps and rejects blank-only instructions", () => {
    assert.throws(
      () => createRecipe(db, { title: "Blank Steps", ingredients: ["flour"], instructions: ["   "] }),
      { name: "ValidationError", message: /instruction/i }
    );
    const r = createRecipe(db, { title: "Tidy", ingredients: ["flour"], instructions: ["  Mix  ", "", "Bake"] });
    assert.deepEqual(r.instructions, ["Mix", "Bake"]);
  });

  it("rejects a title longer than 200 characters", () => {
    assert.throws(
      () => createRecipe(db, { title: "A".repeat(201), ingredients: ["flour"], instructions: ["mix"] }),
      { name: "ValidationError", message: /title/i }
    );
  });
});

describe("updateRecipe and deleteRecipe edge cases (regressions)", () => {
  let db: DB;
  before(() => { db = freshDb(); });

  it("throws NotFoundError when updating a recipe that does not exist", () => {
    assert.throws(
      () => updateRecipe(db, 99999, { title: "Nope", ingredients: ["salt"], instructions: ["none"] }),
      { name: "NotFoundError" }
    );
  });

  it("rejects a whitespace-only title on update and keeps the stored recipe unchanged", () => {
    const r = createRecipe(db, { title: "Keep Me", ingredients: ["rice"], instructions: ["cook"] });
    assert.throws(
      () => updateRecipe(db, r.id, { title: "  ", ingredients: ["beans"], instructions: ["stir"] }),
      { name: "ValidationError", message: /title/i }
    );
    const after = getRecipe(db, r.id);
    assert.ok(after);
    assert.equal(after.title, "Keep Me");
    assert.deepEqual(after.ingredients.map((i) => i.name), ["rice"]);
  });

  it("reports whether a delete removed anything", () => {
    const r = createRecipe(db, { title: "Temp", ingredients: ["x"], instructions: ["y"] });
    assert.equal(deleteRecipe(db, r.id), true);
    assert.equal(deleteRecipe(db, r.id), false);
  });
});

describe("matchRecipes missing ingredients (US-1 regression)", () => {
  let db: DB;
  let ids: Record<string, number>;
  before(() => {
    db = freshDb();
    createRecipe(db, { title: "Omelette", ingredients: ["eggs", "butter"], instructions: ["cook"] });
    createRecipe(db, { title: "Pancakes", ingredients: ["eggs", "flour", "milk"], instructions: ["cook"] });
    const rows = db.prepare("SELECT id, name FROM ingredients").all() as { id: number; name: string }[];
    ids = Object.fromEntries(rows.map((r) => [r.name, r.id]));
  });

  it("lists the missing ingredients of a partial match and none for a full match", () => {
    const results = matchRecipes(db, [ids.eggs, ids.butter]);
    const omelette = results.find((r) => r.title === "Omelette");
    const pancakes = results.find((r) => r.title === "Pancakes");
    assert.ok(omelette && pancakes);
    assert.deepEqual(omelette.missing, []);
    assert.deepEqual(pancakes.missing.map((i) => i.name), ["flour", "milk"]);
  });
});
