// Summarizes RecipeRack's JSON log and applies the alert rules from the
// monitoring plan. In production the same rules would run as metric filters
// and alarms in the log platform (CloudWatch, Loki, Datadog...); this script
// applies them to a local log file so the monitoring can be checked offline.
//
//   node scripts/security-report.ts server.log
//   node server.ts | tee server.log   (any JSON-lines log works)

import { readFileSync } from "node:fs";

interface Entry {
  ts: string;
  level: string;
  event: string;
  ip?: string;
  path?: string;
  status?: number;
  ms?: number;
  requestId?: string;
  error?: string;
  fields?: string[];
}

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/security-report.ts <log file>");
  process.exit(2);
}

// Non-JSON lines (npm banners, stack traces from other tools) are skipped.
const entries: Entry[] = readFileSync(file, "utf8")
  .split("\n")
  .flatMap((line) => {
    try {
      const e = JSON.parse(line) as Entry;
      return e && typeof e.event === "string" ? [e] : [];
    } catch {
      return [];
    }
  });

const WINDOW_MS = 5 * 60 * 1000;
const RULES = [
  { name: "Request flood", events: ["security:rate_limited"], threshold: 1, severity: "HIGH",
    action: "Block or throttle the IP at the edge; check for a scripted client." },
  { name: "Route scanning", events: ["security:unknown_route"], threshold: 5, severity: "MEDIUM",
    action: "Probing for admin or secret paths; consider an edge block." },
  { name: "Id enumeration", events: ["security:not_found"], threshold: 20, severity: "MEDIUM",
    action: "Sequential 404s suggest scraping or enumeration." },
  { name: "Input fuzzing", events: ["security:validation_failed", "security:malformed_body"], threshold: 10, severity: "MEDIUM",
    action: "Repeated invalid input from one client; check for an attack tool or a broken client release." },
  { name: "Server errors", events: ["security:server_error"], threshold: 1, severity: "HIGH",
    action: "Look up the requestId in the log; page the on-call engineer." },
  { name: "NFR-1 budget exceeded", events: ["perf:slow_request"], threshold: 1, severity: "LOW",
    action: "A request took over 500 ms; check load and recent releases." },
] as const;

// ── Totals ──
const requests = entries.filter((e) => e.event === "http:request");
const byEvent = new Map<string, number>();
for (const e of entries) byEvent.set(e.event, (byEvent.get(e.event) ?? 0) + 1);

const pct = (sorted: number[], p: number) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? 0;
const ms = requests.map((r) => r.ms ?? 0).sort((a, b) => a - b);
const errors5xx = requests.filter((r) => (r.status ?? 0) >= 500).length;
const errors4xx = requests.filter((r) => (r.status ?? 0) >= 400 && (r.status ?? 0) < 500).length;

console.log("RecipeRack security report");
console.log(`Log: ${file} (${entries.length} entries${entries.length ? `, ${entries[0].ts} to ${entries.at(-1)!.ts}` : ""})\n`);
console.log(
  `Requests: ${requests.length}   4xx: ${errors4xx}   5xx: ${errors5xx}   ` +
  `p50 ${pct(ms, 0.5)} ms   p95 ${pct(ms, 0.95)} ms   max ${ms.at(-1) ?? 0} ms\n`
);

console.log("Events");
for (const [event, n] of [...byEvent].sort()) {
  if (event.startsWith("security:") || event.startsWith("perf:") || event.startsWith("audit:")) {
    console.log(`  ${event.padEnd(30)} ${String(n).padStart(5)}`);
  }
}

// ── Alert rules: count per IP inside a sliding 5-minute window ──
console.log("\nAlerts (per client IP, 5-minute window)");
let fired = 0;
for (const rule of RULES) {
  const hits = entries.filter((e) => (rule.events as readonly string[]).includes(e.event));
  const byIp = new Map<string, Entry[]>();
  for (const h of hits) byIp.set(h.ip ?? "unknown", [...(byIp.get(h.ip ?? "unknown") ?? []), h]);

  for (const [ip, list] of byIp) {
    let peak = 0;
    for (let i = 0, j = 0; j < list.length; j++) {
      while (Date.parse(list[j].ts) - Date.parse(list[i].ts) > WINDOW_MS) i++;
      peak = Math.max(peak, j - i + 1);
    }
    if (peak >= rule.threshold) {
      fired++;
      const example = list.find((e) => e.requestId)?.requestId;
      console.log(`  [${rule.severity}] ${rule.name}: ${peak} events from ${ip} (threshold ${rule.threshold})`);
      console.log(`         ${rule.action}${example ? ` First requestId: ${example}` : ""}`);
    }
  }
}
if (!fired) console.log("  none");
process.exitCode = fired ? 1 : 0;
