// ─── Assignment TODOs ────────────────────────────────────────────────────────
// TODO-5 [RC 2]: Implement Playwright e2e tests verifying the API returns
//                proper HTTP error responses for invalid input
//   Done: Test NF2 (maps to NFR-2). Requests go through the same origin and
//   dev proxy as the browser, so they exercise the full stack. The
//   regression group covers defects found while testing the starter.
// ─────────────────────────────────────────────────────────────────────────────

import { test, expect, type APIResponse } from "@playwright/test";

const valid = { title: "NF2 Valid Recipe", ingredients: ["eggs"], instructions: ["Cook"] };

/** NFR-2: an error is JSON with a user-facing message and never a stack trace. */
async function expectJsonError(res: APIResponse, status: number, message?: RegExp) {
  expect(res.status()).toBe(status);
  expect(res.headers()["content-type"]).toContain("application/json");
  const text = await res.text();
  expect(text).not.toMatch(/\bat\s+\S+\s+\(|SyntaxError|SqliteError/);
  const body = JSON.parse(text) as { error?: string };
  expect(typeof body.error).toBe("string");
  if (message) expect(body.error).toMatch(message);
}

test.describe("NF2 – Input Validation", () => {
  // TODO-5a: Verify POST /api/recipes with an empty title returns 400
  //          and an error mentioning "title".
  test("POST /api/recipes with missing title returns 400", async ({ page }) => {
    const res = await page.request.post("/api/recipes", { data: { ...valid, title: "" } });
    await expectJsonError(res, 400, /title/i);
  });

  // TODO-5b: Verify POST /api/recipes with an empty ingredients array returns 400
  //          and an error mentioning "ingredient".
  test("POST /api/recipes with missing ingredients returns 400", async ({ page }) => {
    const res = await page.request.post("/api/recipes", { data: { ...valid, ingredients: [] } });
    await expectJsonError(res, 400, /ingredient/i);
  });

  // TODO-5c: Verify POST /api/recipes with an empty instructions array returns 400
  //          and an error mentioning "instruction".
  test("POST /api/recipes with missing instructions returns 400", async ({ page }) => {
    const res = await page.request.post("/api/recipes", { data: { ...valid, instructions: [] } });
    await expectJsonError(res, 400, /instruction/i);
  });

  // TODO-5d: Verify POST /api/recipes with no body returns 400.
  test("POST /api/recipes with no body returns 400", async ({ page }) => {
    const res = await page.request.post("/api/recipes");
    await expectJsonError(res, 400);
  });

  // TODO-5e: Verify GET /api/recipes/:id with a non-existent id returns 404.
  test("GET /api/recipes/:id with non-existent id returns 404", async ({ page }) => {
    const res = await page.request.get("/api/recipes/999999");
    await expectJsonError(res, 404, /not found/i);
  });
});

test.describe("NF2 – Regressions found while testing the starter", () => {
  test("a whitespace-only title is a 400, not a 500 with a stack trace", async ({ page }) => {
    const res = await page.request.post("/api/recipes", { data: { ...valid, title: "    " } });
    await expectJsonError(res, 400, /title/i);
  });

  test("blank ingredient names are rejected instead of saving an invisible recipe", async ({ page }) => {
    const res = await page.request.post("/api/recipes", { data: { ...valid, ingredients: ["  ", ""] } });
    await expectJsonError(res, 400, /ingredient/i);
  });

  test("malformed JSON gets a JSON 400 without internals", async ({ page }) => {
    const res = await page.request.post("/api/recipes", {
      headers: { "Content-Type": "application/json" },
      data: '{"title": "Broken",',
    });
    await expectJsonError(res, 400, /valid JSON/);
  });

  test("wrong field types get a 400 naming each problem", async ({ page }) => {
    const res = await page.request.post("/api/recipes", { data: { title: 42, ingredients: "eggs", instructions: [] } });
    await expectJsonError(res, 400, /Title must be text.*Ingredients must be a list/);
  });

  test("PUT and DELETE on a missing recipe return 404", async ({ page }) => {
    await expectJsonError(await page.request.put("/api/recipes/999999", { data: valid }), 404);
    await expectJsonError(await page.request.delete("/api/recipes/999999"), 404);
  });

  test("PUT with a blank title is a 400 and leaves the stored recipe unchanged", async ({ page }) => {
    const created = (await (await page.request.post("/api/recipes", { data: valid })).json()) as { id: number };
    const res = await page.request.put(`/api/recipes/${created.id}`, { data: { ...valid, title: "  " } });
    await expectJsonError(res, 400, /title/i);
    const stored = (await (await page.request.get(`/api/recipes/${created.id}`)).json()) as { title: string };
    expect(stored.title).toBe(valid.title);
    await page.request.delete(`/api/recipes/${created.id}`);
  });

  test("invalid discover and search parameters return 400", async ({ page }) => {
    await expectJsonError(await page.request.get("/api/discover?ingredientIds=1,abc"), 400, /ingredientIds/);
    await expectJsonError(await page.request.get("/api/recipes?q=a&q=b"), 400);
  });
});

test.describe("NF2 – Client-side validation", () => {
  test("the form blocks an incomplete recipe without calling the API", async ({ page }) => {
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/recipes") && r.method() !== "GET") writes.push(`${r.method()} ${r.url()}`);
    });

    await page.goto("/recipes");
    await page.getByRole("button", { name: /add recipe/i }).click();
    const modal = page.getByTestId("modal");
    await modal.getByLabel("Title").fill("   ");
    await modal.getByRole("button", { name: /save/i }).click();

    await expect(modal.getByRole("alert")).toHaveText(
      "Title is required; At least one ingredient is required; At least one instruction is required"
    );
    for (const field of ["Title", "Ingredients", "Instructions"]) {
      await expect(modal.getByLabel(field)).toHaveAttribute("aria-invalid", "true");
    }
    expect(writes).toEqual([]);
  });
});
