// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-6 [RC 3]: Implement security monitoring middleware (helmet, rate
//                limiting, request logging)
// ─────────────────────────────────────────────────────────────────────────────

import express from "express";
import { z } from "zod";
import path from "path";
import { fileURLToPath } from "url";
import { openDb, applySchema } from "./db.ts";
import {
  createRecipe,
  getRecipe,
  listRecipes,
  searchRecipes,
  updateRecipe,
  deleteRecipe,
  listIngredients,
  matchRecipes,
} from "./service.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── DB ──────────────────────────────────────────────────────────────────────

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(__dirname, "reciperack.db");
const db = openDb(dbPath);
applySchema(db);

// ─── Schemas ─────────────────────────────────────────────────────────────────

const RecipeBodySchema = z.object({
  title: z.string().min(1, "Title is required"),
  ingredients: z.array(z.string()).min(1, "At least one ingredient is required"),
  instructions: z.array(z.string()).min(1, "At least one instruction is required"),
});

// ─── App ─────────────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());

// TODO-6 [RC 3]: Import the three security middleware functions from
// middleware.ts (security headers, rate limiting, and request logging),
// then register them here with app.use().

// ─── Recipes ─────────────────────────────────────────────────────────────────

app.get("/api/recipes", (req, res) => {
  const q = (req.query.q as string) ?? "";
  if (q) {
    res.json(searchRecipes(db, q));
  } else {
    res.json(listRecipes(db));
  }
});

app.get("/api/recipes/:id", (req, res) => {
  const recipe = getRecipe(db, Number(req.params.id));
  if (!recipe) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(recipe);
});

app.post("/api/recipes", (req, res) => {
  const result = RecipeBodySchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: result.error.issues.map((i) => i.message).join("; ") });
    return;
  }
  res.status(201).json(createRecipe(db, result.data));
});

app.put("/api/recipes/:id", (req, res) => {
  const result = RecipeBodySchema.safeParse(req.body);
  if (!result.success) {
    res.status(400).json({ error: result.error.issues.map((i) => i.message).join("; ") });
    return;
  }
  res.json(updateRecipe(db, Number(req.params.id), result.data));
});

app.delete("/api/recipes/:id", (req, res) => {
  deleteRecipe(db, Number(req.params.id));
  res.status(204).send();
});

// ─── Ingredients ─────────────────────────────────────────────────────────────

app.get("/api/ingredients", (req, res) => {
  const q = (req.query.q as string) ?? "";
  res.json(listIngredients(db, q));
});

// ─── Discover ─────────────────────────────────────────────────────────────────

app.get("/api/discover", (req, res) => {
  const raw = (req.query.ingredientIds as string) ?? "";
  const ingredientIds = raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => !isNaN(n) && n > 0);
  res.json(matchRecipes(db, ingredientIds));
});

// ─── Start ───────────────────────────────────────────────────────────────────

const PORT = Number(process.env.PORT ?? 3000);
app.listen(PORT, (err) => {
  if (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
  console.log(`Backend listening on http://localhost:${PORT}`);
});
