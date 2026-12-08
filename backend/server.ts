// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-6 [RC 3]: Implement security monitoring middleware (helmet, rate
//                limiting, request logging)
//   Done: createApp() registers requestContext, requestLogger,
//   securityHeaders and rateLimiter (middleware.ts), and every
//   security-relevant outcome is logged as structured JSON (logger.ts).
// ─────────────────────────────────────────────────────────────────────────────

import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import path from "path";
import { fileURLToPath } from "url";
import { openDb, applySchema, type DB } from "./db.ts";
import {
  createRecipe,
  getRecipe,
  listRecipes,
  searchRecipes,
  updateRecipe,
  deleteRecipe,
  listIngredients,
  matchRecipes,
  LIMITS,
  NotFoundError,
  ValidationError,
} from "./service.ts";
import { securityHeaders, rateLimiter, requestLogger, requestContext } from "./middleware.ts";
import { createLogger, logSecurityEvent, type Logger } from "./logger.ts";
import pkg from "./package.json" with { type: "json" };

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const VERSION: string = pkg.version;

// ─── Schemas ─────────────────────────────────────────────────────────────────

const RecipeBodySchema = z.object(
  {
    title: z
      .string({ error: "Title must be text" })
      .trim()
      .min(1, "Title is required")
      .max(LIMITS.titleMax, `Title must be ${LIMITS.titleMax} characters or fewer`),
    ingredients: z
      .array(z.string({ error: "Each ingredient must be text" }), { error: "Ingredients must be a list" })
      .min(1, "At least one ingredient is required")
      .max(LIMITS.listMax, `A recipe can have at most ${LIMITS.listMax} ingredients`),
    instructions: z
      .array(z.string({ error: "Each instruction must be text" }), { error: "Instructions must be a list" })
      .min(1, "At least one instruction is required")
      .max(LIMITS.listMax, `A recipe can have at most ${LIMITS.listMax} steps`),
  },
  { error: "Request body must be a JSON object with a title, ingredients and instructions" }
);

const SearchQuerySchema = z.object({
  q: z
    .string({ error: "q must be a single search term" })
    .max(100, "Search terms must be 100 characters or fewer")
    .optional(),
});

const DiscoverQuerySchema = z.object({
  ingredientIds: z
    .string({ error: "ingredientIds must be a single comma-separated list" })
    .optional()
    .transform((raw, ctx) => {
      const tokens = (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      if (tokens.some((t) => !/^[1-9]\d{0,9}$/.test(t))) {
        ctx.addIssue({ code: "custom", message: "ingredientIds must be positive whole numbers separated by commas" });
        return z.NEVER;
      }
      if (tokens.length > 200) {
        ctx.addIssue({ code: "custom", message: "Select at most 200 ingredients" });
        return z.NEVER;
      }
      return [...new Set(tokens.map(Number))];
    }),
});

/** Parses input with a Zod schema; on failure throws a ValidationError naming the bad fields. */
function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues;
    throw new ValidationError(
      [...new Set(issues.map((i) => i.message))].join("; "),
      issues.map((i) => i.path.join(".") || "(body)")
    );
  }
  return result.data;
}

/** Route ids must be positive whole numbers; anything else cannot exist, so it is a 404. */
function parseId(raw: string): number {
  if (!/^[1-9]\d{0,9}$/.test(raw)) throw new NotFoundError("Recipe not found");
  return Number(raw);
}

// ─── App ─────────────────────────────────────────────────────────────────────

export interface AppOptions {
  db: DB;
  log?: Logger;
  /** Requests per IP per 15 minutes before 429 (default 1000). */
  rateLimitMax?: number;
  /** Requests slower than this are logged as perf:slow_request (default 500 ms). */
  slowRequestMs?: number;
  /** When set, serves the built frontend (frontend/dist) from the same origin. */
  staticDir?: string;
  /** Express "trust proxy" setting when running behind a load balancer. */
  trustProxy?: string | number | boolean;
}

export function createApp({
  db,
  log = createLogger(),
  rateLimitMax = 1000,
  slowRequestMs = 500,
  staticDir,
  trustProxy,
}: AppOptions) {
  const app = express();
  if (trustProxy !== undefined) app.set("trust proxy", trustProxy);

  // ── Security monitoring (TODO-6, RC 3) ──
  // Order matters: the id and the logger come first so that every outcome,
  // including rate-limited and malformed requests, is logged with an id.
  app.use(requestContext());
  app.use(requestLogger({ log, slowRequestMs }));
  app.use(securityHeaders());

  // Health check for load balancers, uptime monitors and post-deploy checks:
  // reports the running version and whether the database answers. It sits
  // before the rate limiter so frequent probes never use up a client's quota.
  const startedAt = Date.now();
  app.get("/api/health", (_req, res) => {
    let database = "ok";
    try {
      db.prepare("SELECT 1").get();
    } catch {
      database = "unavailable";
    }
    res.status(database === "ok" ? 200 : 503).json({
      status: database === "ok" ? "ok" : "degraded",
      version: VERSION,
      database,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    });
  });

  app.use("/api", rateLimiter({ limit: rateLimitMax, log }));
  app.use(express.json({ limit: "100kb" }));

  // ─── Recipes ───────────────────────────────────────────────────────────────

  app.get("/api/recipes", (req, res) => {
    const { q = "" } = parse(SearchQuerySchema, req.query);
    res.json(q.trim() ? searchRecipes(db, q) : listRecipes(db));
  });

  app.get("/api/recipes/:id", (req, res) => {
    const recipe = getRecipe(db, parseId(req.params.id));
    if (!recipe) throw new NotFoundError("Recipe not found");
    res.json(recipe);
  });

  app.post("/api/recipes", (req, res) => {
    const recipe = createRecipe(db, parse(RecipeBodySchema, req.body));
    log("info", "audit:recipe_created", { requestId: res.locals.requestId, recipeId: recipe.id });
    res.status(201).json(recipe);
  });

  app.put("/api/recipes/:id", (req, res) => {
    const id = parseId(req.params.id);
    const recipe = updateRecipe(db, id, parse(RecipeBodySchema, req.body));
    log("info", "audit:recipe_updated", { requestId: res.locals.requestId, recipeId: id });
    res.json(recipe);
  });

  app.delete("/api/recipes/:id", (req, res) => {
    const id = parseId(req.params.id);
    if (!deleteRecipe(db, id)) throw new NotFoundError("Recipe not found");
    log("info", "audit:recipe_deleted", { requestId: res.locals.requestId, recipeId: id });
    res.status(204).send();
  });

  // ─── Ingredients ───────────────────────────────────────────────────────────

  app.get("/api/ingredients", (req, res) => {
    const { q = "" } = parse(SearchQuerySchema, req.query);
    res.json(listIngredients(db, q));
  });

  // ─── Discover ──────────────────────────────────────────────────────────────

  app.get("/api/discover", (req, res) => {
    const { ingredientIds } = parse(DiscoverQuerySchema, req.query);
    res.json(matchRecipes(db, ingredientIds));
  });

  // Unknown API routes: JSON 404 and a log entry (scanners probe paths like these).
  app.use("/api", (req, res) => {
    logSecurityEvent(log, req, res, "unknown_route");
    res.status(404).json({ error: "Not found" });
  });

  // ─── Built frontend (release bundle) ───────────────────────────────────────

  if (staticDir) {
    app.use(express.static(staticDir));
    app.get("/{*path}", (_req, res) => res.sendFile(path.join(staticDir, "index.html")));
  }

  // ─── Errors: JSON for every failure, never a stack trace ───────────────────

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) return next(err);
    const requestId = res.locals.requestId as string;

    if (err instanceof ValidationError) {
      logSecurityEvent(log, req, res, "validation_failed", { fields: err.fields, reason: err.message });
      res.status(400).json({ error: err.message });
      return;
    }
    if (err instanceof NotFoundError) {
      logSecurityEvent(log, req, res, "not_found", {}, "info");
      res.status(404).json({ error: err.message });
      return;
    }
    const bodyError = err as { type?: string; status?: number };
    if (bodyError.type === "entity.parse.failed") {
      logSecurityEvent(log, req, res, "malformed_body", { reason: "invalid JSON" });
      res.status(400).json({ error: "Request body must be valid JSON" });
      return;
    }
    if (bodyError.type === "entity.too.large") {
      logSecurityEvent(log, req, res, "malformed_body", { reason: "body over 100kb" });
      res.status(413).json({ error: "Request body is too large" });
      return;
    }
    if (bodyError.status && bodyError.status >= 400 && bodyError.status < 500) {
      logSecurityEvent(log, req, res, "malformed_body", { reason: bodyError.type ?? "bad request" });
      res.status(bodyError.status).json({ error: "The request could not be processed" });
      return;
    }

    const e = err instanceof Error ? err : new Error(String(err));
    logSecurityEvent(log, req, res, "server_error", { error: e.message, stack: e.stack }, "error");
    res.status(500).json({ error: "Something went wrong on our side. Please try again.", requestId });
  });

  return app;
}

// ─── Start (only when run directly: `node server.ts`) ────────────────────────

if (import.meta.main) {
  const dbPath = process.env.DB_PATH
    ? path.resolve(process.env.DB_PATH)
    : path.join(__dirname, "reciperack.db");
  const db = openDb(dbPath);
  applySchema(db);

  const envInt = (name: string, fallback: number) => {
    const n = Number(process.env[name]);
    return Number.isInteger(n) && n > 0 ? n : fallback;
  };

  // "2" means trust two proxy hops; "true"/"loopback"/a subnet are passed through.
  const parseTrustProxy = (v?: string) =>
    v === undefined ? undefined : /^\d+$/.test(v) ? Number(v) : v === "true" ? true : v;

  const log = createLogger();
  const rateLimitMax = envInt("RATE_LIMIT_MAX", 1000);
  const app = createApp({
    db,
    log,
    rateLimitMax,
    slowRequestMs: envInt("SLOW_REQUEST_MS", 500),
    staticDir: process.env.STATIC_DIR ? path.resolve(process.env.STATIC_DIR) : undefined,
    trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  });

  const PORT = Number(process.env.PORT ?? 3000);
  app.listen(PORT, (err) => {
    if (err) {
      log("error", "app:start_failed", { error: err.message });
      process.exit(1);
    }
    log("info", "app:start", { version: VERSION, url: `http://localhost:${PORT}`, rateLimitMax });
  });
}
