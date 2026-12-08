// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-4 [RC 2]: Implement a Playwright e2e test verifying the discover
//                endpoint responds within 1000ms after seeding recipes
//   Done: Test NF1 (maps to NFR-1). The database gets 500 extra recipes
//   (NFR-1 names "up to 500 recipes", more than the 20 the hint asks for),
//   then the discover endpoint and every other endpoint are timed.
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect, type Page } from "@playwright/test";
import { createRecipeViaApi } from "./helpers.ts";

const PERF_RECIPES = 500;
const SAMPLES = 10;

const ingredientPool = [
  "salt", "pepper", "garlic", "onion", "olive oil", "butter", "flour", "sugar",
  "eggs", "milk", "water", "lemon juice", "chicken", "beef", "pork", "fish",
  "shrimp", "tofu", "tomato", "potato", "carrot", "celery", "spinach", "kale",
  "pasta", "rice", "bread", "cheese", "cream", "vinegar", "soy sauce", "honey",
];

/** Times `samples` sequential calls after one untimed warm-up call. */
async function time(samples: number, call: () => Promise<{ ok(): boolean; status(): number }>) {
  const first = await call();
  expect(first.ok(), `warm-up returned ${first.status()}`).toBe(true);
  const ms: number[] = [];
  for (let i = 0; i < samples; i++) {
    const start = performance.now();
    const res = await call();
    ms.push(performance.now() - start);
    expect(res.ok(), `request returned ${res.status()}`).toBe(true);
  }
  ms.sort((a, b) => a - b);
  const pick = (p: number) => Math.round(ms[Math.min(ms.length - 1, Math.ceil(p * ms.length) - 1)]);
  return { p50: pick(0.5), p95: pick(0.95), max: Math.round(ms[ms.length - 1]) };
}

test.describe("NF1 – Performance", () => {
  // Seed 500 recipes through the API once for this file. They are created in
  // batches of 20 (well under the macOS listen backlog) and count toward the
  // real 1,000-requests-per-15-minutes rate limit, which the suite stays under.
  test.beforeAll(async ({ browser }, testInfo) => {
    test.setTimeout(120_000);
    const page = await browser.newPage({ baseURL: testInfo.project.use.baseURL });
    for (let start = 0; start < PERF_RECIPES; start += 20) {
      await Promise.all(
        Array.from({ length: 20 }, (_, k) => {
          const i = start + k;
          const offset = i % (ingredientPool.length - 5);
          return createRecipeViaApi(page, {
            title: `Perf Recipe ${String(i + 1).padStart(3, "0")}`,
            ingredients: ingredientPool.slice(offset, offset + 3 + (i % 4)),
            instructions: ["Prepare ingredients", `Cook for ${(i % 30) + 10} minutes`, "Serve warm"],
          });
        })
      );
    }
    await page.close();
  });

  async function ingredientIds(page: Page, names: string[]) {
    const all = (await (await page.request.get("/api/ingredients")).json()) as { id: number; name: string }[];
    return all.filter((i) => names.includes(i.name)).map((i) => i.id);
  }

  // TODO-4: Seed at least 20 recipes via the API, then time a GET request to
  //         the discover endpoint and assert it responds in under 1000ms.
  test("GET /api/discover responds within 1000ms with many recipes in DB", async ({ page }, testInfo) => {
    const recipes = (await (await page.request.get("/api/recipes")).json()) as unknown[];
    expect(recipes.length).toBeGreaterThanOrEqual(PERF_RECIPES);

    const ids = await ingredientIds(page, ["salt", "garlic", "eggs", "flour", "butter", "tomato"]);
    expect(ids).toHaveLength(6);

    let matched = 0;
    const stats = await time(SAMPLES, async () => {
      const res = await page.request.get(`/api/discover?ingredientIds=${ids.join(",")}`);
      matched = ((await res.json()) as unknown[]).length;
      return res;
    });
    expect(matched).toBe(recipes.length);

    await testInfo.attach("discover-timing.json", {
      body: JSON.stringify({ recipes: recipes.length, samples: SAMPLES, ...stats }, null, 2),
      contentType: "application/json",
    });
    expect(stats.max, `slowest discover call took ${stats.max} ms`).toBeLessThan(1000);
  });

  test("every API endpoint responds within 500ms under normal load", async ({ page }, testInfo) => {
    const ids = await ingredientIds(page, ["salt", "garlic", "eggs"]);
    const target = (await (await page.request.get("/api/recipes?q=Perf%20Recipe%20250")).json()) as { id: number }[];
    const recipe = { title: "NF1 Timing Recipe", ingredients: ["salt", "rice"], instructions: ["Cook"] };

    const scratchIds: number[] = [];
    const endpoints: Record<string, () => Promise<{ ok(): boolean; status(): number }>> = {
      "GET /api/recipes": () => page.request.get("/api/recipes"),
      "GET /api/recipes?q=": () => page.request.get("/api/recipes?q=garlic"),
      "GET /api/recipes/:id": () => page.request.get(`/api/recipes/${target[0].id}`),
      "GET /api/ingredients?q=": () => page.request.get("/api/ingredients?q=sa"),
      "GET /api/discover": () => page.request.get(`/api/discover?ingredientIds=${ids.join(",")}`),
      "GET /api/health": () => page.request.get("/api/health"),
      "POST /api/recipes": async () => {
        const res = await page.request.post("/api/recipes", { data: recipe });
        scratchIds.push(((await res.json()) as { id: number }).id);
        return res;
      },
      "PUT /api/recipes/:id": () => page.request.put(`/api/recipes/${scratchIds[0]}`, { data: recipe }),
      "DELETE /api/recipes/:id": () => page.request.delete(`/api/recipes/${scratchIds.pop()}`),
    };

    const results: Record<string, { p50: number; p95: number; max: number }> = {};
    // POST creates 11 scratch recipes (warm-up + samples); PUT edits one and
    // DELETE removes all 11, so the timing run leaves no data behind.
    for (const [name, call] of Object.entries(endpoints)) {
      results[name] = await time(SAMPLES, call);
    }

    await testInfo.attach("endpoint-timings.json", {
      body: JSON.stringify(results, null, 2),
      contentType: "application/json",
    });
    for (const [name, r] of Object.entries(results)) {
      expect(r.max, `${name}: slowest call took ${r.max} ms`).toBeLessThan(500);
    }
  });
});
