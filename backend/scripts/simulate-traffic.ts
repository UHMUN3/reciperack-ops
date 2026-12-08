// Sends a scripted mix of normal and hostile traffic to a running backend so
// the security monitoring can be demonstrated end to end:
//
//   RATE_LIMIT_MAX=150 node server.ts > server.log          (terminal 1)
//   node scripts/simulate-traffic.ts http://localhost:3000   (terminal 2)
//   node scripts/security-report.ts server.log
//
// Every request here is harmless to the data: bad input is rejected by
// validation, and injection-style search terms are plain text to SQLite.

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const json = { "Content-Type": "application/json" };

async function send(label: string, count: number, make: (i: number) => Promise<Response>) {
  const statuses = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const res = await make(i);
    await res.arrayBuffer();
    statuses.set(res.status, (statuses.get(res.status) ?? 0) + 1);
  }
  const summary = [...statuses].map(([s, n]) => `${n}×${s}`).join(", ");
  console.log(`${label.padEnd(46)} ${summary}`);
}

console.log(`Simulating traffic against ${base}\n`);

await send("Normal use: list, search, discover", 20, (i) =>
  fetch(`${base}${["/api/recipes", "/api/recipes?q=garlic", "/api/ingredients?q=sa", "/api/discover?ingredientIds=1,2,3"][i % 4]}`)
);

await send("Normal use: create a recipe", 1, () =>
  fetch(`${base}/api/recipes`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ title: "Monitoring Demo Soup", ingredients: ["water", "salt"], instructions: ["Boil"] }),
  })
);

await send("Input fuzzing: invalid recipe bodies", 12, (i) =>
  fetch(`${base}/api/recipes`, {
    method: "POST",
    headers: json,
    body: JSON.stringify([{ title: "" }, { title: 7, ingredients: "x" }, { title: "   ", ingredients: [], instructions: [] }][i % 3]),
  })
);

await send("Malformed JSON bodies", 5, () =>
  fetch(`${base}/api/recipes`, { method: "POST", headers: json, body: '{"title": "unterminated' })
);

await send("Injection-style search terms (stored as text)", 4, (i) =>
  fetch(`${base}/api/recipes?q=${encodeURIComponent(["' OR 1=1 --", "<script>alert(1)</script>", "'; DROP TABLE recipes; --", "../../etc/passwd"][i])}`)
);

await send("Id enumeration: GET /api/recipes/9000..9024", 25, (i) => fetch(`${base}/api/recipes/${9000 + i}`));

await send("Route scanning: admin, .env, users, debug", 12, (i) =>
  fetch(`${base}${["/api/admin", "/api/.env", "/api/users", "/api/debug", "/api/config", "/api/v1/recipes"][i % 6]}`)
);

await send("Flood: 150 rapid requests (rate limit)", 150, () => fetch(`${base}/api/recipes?q=soup`));

console.log("\nDone. Run scripts/security-report.ts on the server log to see what monitoring recorded.");
