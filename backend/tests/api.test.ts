// Integration tests: the real Express app (routes, validation, middleware,
// error handler and logger) running on an ephemeral port against an in-memory
// SQLite database. They sit between the service unit tests and the Playwright
// end-to-end tests, and they are the evidence that security monitoring works.

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { openDb, applySchema, type DB } from "../db.ts";
import { createApp, VERSION, type AppOptions } from "../server.ts";
import { createLogger, type LogEntry } from "../logger.ts";

interface TestApp {
  db: DB;
  base: string;
  logs: LogEntry[];
  close: () => Promise<void>;
}

async function startApp(options: Partial<AppOptions> = {}): Promise<TestApp> {
  const db = openDb(":memory:");
  applySchema(db);
  const logs: LogEntry[] = [];
  const log = createLogger((line) => logs.push(JSON.parse(line) as LogEntry));
  const app = createApp({ db, log, ...options });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  return {
    db,
    base: `http://127.0.0.1:${port}`,
    logs,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

const json = { "Content-Type": "application/json" };
const soup = { title: "Tomato Soup", ingredients: ["tomato", "basil"], instructions: ["Simmer", "Blend"] };

/** Log entries are written when the response finishes, so wait a tick before reading them. */
const settle = () => new Promise((r) => setTimeout(r, 20));

describe("API integration: recipes round-trip through Express and SQLite", () => {
  let t: TestApp;
  before(async () => { t = await startApp(); });
  after(async () => { await t.close(); });

  it("creates, reads, updates and deletes a recipe over HTTP", async () => {
    const created = await fetch(`${t.base}/api/recipes`, { method: "POST", headers: json, body: JSON.stringify(soup) });
    assert.equal(created.status, 201);
    const { id } = (await created.json()) as { id: number };

    const read = await fetch(`${t.base}/api/recipes/${id}`);
    assert.equal(read.status, 200);
    assert.deepEqual(((await read.json()) as { instructions: string[] }).instructions, ["Simmer", "Blend"]);

    const updated = await fetch(`${t.base}/api/recipes/${id}`, {
      method: "PUT", headers: json, body: JSON.stringify({ ...soup, title: "Roasted Tomato Soup" }),
    });
    assert.equal(updated.status, 200);
    assert.equal(((await updated.json()) as { title: string }).title, "Roasted Tomato Soup");

    const deleted = await fetch(`${t.base}/api/recipes/${id}`, { method: "DELETE" });
    assert.equal(deleted.status, 204);
    assert.equal((await fetch(`${t.base}/api/recipes/${id}`)).status, 404);

    await settle();
    const audit = t.logs.filter((e) => e.event.startsWith("audit:")).map((e) => e.event);
    assert.deepEqual(audit, ["audit:recipe_created", "audit:recipe_updated", "audit:recipe_deleted"]);
  });

  it("returns discover results with match status and missing ingredients", async () => {
    await fetch(`${t.base}/api/recipes`, { method: "POST", headers: json, body: JSON.stringify(soup) });
    const ings = (await (await fetch(`${t.base}/api/ingredients?q=tomato`)).json()) as { id: number }[];
    const res = await fetch(`${t.base}/api/discover?ingredientIds=${ings[0].id}`);
    assert.equal(res.status, 200);
    const [match] = (await res.json()) as { match: string; missing: { name: string }[] }[];
    assert.equal(match.match, "partial");
    assert.deepEqual(match.missing.map((i) => i.name), ["basil"]);
  });
});

describe("API integration: NFR-2 error responses", () => {
  let t: TestApp;
  before(async () => { t = await startApp(); });
  after(async () => { await t.close(); });

  it("answers malformed JSON with a JSON 400 and no stack trace", async () => {
    const res = await fetch(`${t.base}/api/recipes`, { method: "POST", headers: json, body: "{bad json" });
    assert.equal(res.status, 400);
    assert.match(res.headers.get("content-type") ?? "", /application\/json/);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { error: "Request body must be valid JSON" });
    assert.doesNotMatch(text, /SyntaxError|\bat\s/);
  });

  it("answers PUT and DELETE on a missing recipe with 404", async () => {
    const put = await fetch(`${t.base}/api/recipes/99999`, { method: "PUT", headers: json, body: JSON.stringify(soup) });
    assert.equal(put.status, 404);
    const del = await fetch(`${t.base}/api/recipes/99999`, { method: "DELETE" });
    assert.equal(del.status, 404);
  });

  it("rejects malformed query strings with 400", async () => {
    assert.equal((await fetch(`${t.base}/api/discover?ingredientIds=1,abc`)).status, 400);
    assert.equal((await fetch(`${t.base}/api/recipes?q=a&q=b`)).status, 400);
    assert.equal((await fetch(`${t.base}/api/ingredients?q=${"x".repeat(101)}`)).status, 400);
    const tooMany = Array.from({ length: 201 }, (_, i) => i + 1).join(",");
    assert.equal((await fetch(`${t.base}/api/discover?ingredientIds=${tooMany}`)).status, 400);
  });

  it("answers oversized bodies with 413", async () => {
    const big = { ...soup, instructions: ["x".repeat(200_000)] };
    const res = await fetch(`${t.base}/api/recipes`, { method: "POST", headers: json, body: JSON.stringify(big) });
    assert.equal(res.status, 413);
  });
});

describe("API integration: security monitoring", () => {
  let t: TestApp;
  before(async () => { t = await startApp({ slowRequestMs: -1 }); });
  after(async () => { await t.close(); });

  it("sends security headers and a request id that matches the log entry", async () => {
    const res = await fetch(`${t.base}/api/recipes`);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'self'/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    const requestId = res.headers.get("x-request-id");
    assert.match(requestId ?? "", /^[0-9a-f-]{36}$/);

    await settle();
    const entry = t.logs.find((e) => e.event === "http:request" && e.requestId === requestId);
    assert.ok(entry, "the request should be logged with the same id");
    assert.equal(entry.status, 200);
    assert.equal(typeof entry.ms, "number");
  });

  it("logs validation failures with field names but never the submitted values", async () => {
    const body = { title: "   ", ingredients: ["secret-sauce-4471"], instructions: ["step"] };
    const res = await fetch(`${t.base}/api/recipes`, { method: "POST", headers: json, body: JSON.stringify(body) });
    assert.equal(res.status, 400);
    await settle();
    const event = t.logs.find((e) => e.event === "security:validation_failed");
    assert.ok(event);
    assert.deepEqual(event.fields, ["title"]);
    assert.equal(event.level, "warn");
    assert.doesNotMatch(JSON.stringify(t.logs), /secret-sauce-4471/);
  });

  it("logs probes of unknown API routes", async () => {
    const res = await fetch(`${t.base}/api/admin/users`);
    assert.equal(res.status, 404);
    await settle();
    assert.ok(t.logs.some((e) => e.event === "security:unknown_route" && e.path === "/api/admin/users"));
  });

  it("flags requests slower than the NFR-1 budget", async () => {
    await fetch(`${t.base}/api/recipes`);
    await settle();
    assert.ok(t.logs.some((e) => e.event === "perf:slow_request"));
  });
});

describe("API integration: rate limiting", () => {
  let t: TestApp;
  before(async () => { t = await startApp({ rateLimitMax: 3 }); });
  after(async () => { await t.close(); });

  it("returns 429 once an IP exceeds the limit and logs the event", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await fetch(`${t.base}/api/recipes`)).status);
    assert.deepEqual(statuses, [200, 200, 200, 429, 429]);

    const limited = await fetch(`${t.base}/api/recipes`);
    assert.deepEqual(await limited.json(), { error: "Too many requests, please try again later" });
    assert.match(limited.headers.get("ratelimit-policy") ?? "", /"3-in-15min"/);

    await settle();
    assert.equal(t.logs.filter((e) => e.event === "security:rate_limited").length, 3);
  });
});

describe("API integration: unexpected server errors", () => {
  let t: TestApp;
  before(async () => { t = await startApp(); });
  after(async () => { await t.close(); });

  it("returns a generic 500 with a request id and keeps the stack trace in the log", async () => {
    t.db.close(); // simulate the database going away
    const res = await fetch(`${t.base}/api/recipes`);
    assert.equal(res.status, 500);
    const body = (await res.json()) as { error: string; requestId: string };
    assert.equal(body.error, "Something went wrong on our side. Please try again.");
    assert.equal(body.requestId, res.headers.get("x-request-id"));

    await settle();
    const event = t.logs.find((e) => e.event === "security:server_error");
    assert.ok(event);
    assert.equal(event.level, "error");
    assert.equal(event.requestId, body.requestId);
    assert.match(String(event.stack), /at /);
  });
});

describe("API integration: health check", () => {
  let t: TestApp;
  before(async () => { t = await startApp({ rateLimitMax: 2 }); });
  after(async () => { await t.close(); });

  it("reports the running version and a healthy database", async () => {
    const res = await fetch(`${t.base}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; version: string; database: string };
    assert.equal(body.status, "ok");
    assert.equal(body.version, VERSION);
    assert.match(body.version, /^\d+\.\d+\.\d+$/);
    assert.equal(body.database, "ok");
  });

  it("is not rate limited, so frequent probes never lock out a client", async () => {
    for (let i = 0; i < 5; i++) assert.equal((await fetch(`${t.base}/api/health`)).status, 200);
  });

  it("answers 503 when the database is unavailable", async () => {
    t.db.close();
    const res = await fetch(`${t.base}/api/health`);
    assert.equal(res.status, 503);
    assert.deepEqual(
      { ...((await res.json()) as object), uptimeSeconds: 0 },
      { status: "degraded", version: VERSION, database: "unavailable", uptimeSeconds: 0 }
    );
  });
});
