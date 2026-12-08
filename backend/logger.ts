// Structured JSON logging for RecipeRack (security monitoring, RC 3).
//
// Every log entry is one JSON object per line on stdout, so a log shipper
// (CloudWatch, Loki, Datadog, ...) can index fields such as `event`, `ip` and
// `requestId` without parsing free text. Request bodies are never logged.

import type { Request, Response } from "express";

export type Level = "info" | "warn" | "error";

export interface LogEntry {
  ts: string;
  level: Level;
  event: string;
  [field: string]: unknown;
}

export type Logger = (level: Level, event: string, fields?: Record<string, unknown>) => void;

/** Creates a logger that writes one JSON line per entry (stdout by default). */
export function createLogger(
  write: (line: string) => void = (line) => process.stdout.write(line + "\n")
): Logger {
  return (level, event, fields = {}) => {
    const entry: LogEntry = { ts: new Date().toISOString(), level, event, ...fields };
    write(JSON.stringify(entry));
  };
}

/** The fields that tie a log entry to one HTTP request. */
export function requestFields(req: Request, res: Response): Record<string, unknown> {
  return {
    requestId: res.locals.requestId as string | undefined,
    ip: req.ip,
    method: req.method,
    path: req.originalUrl.slice(0, 300),
  };
}

/**
 * Records a security-relevant event (validation failure, 404, rate limit,
 * malformed body, server error) together with who sent the request.
 */
export function logSecurityEvent(
  log: Logger,
  req: Request,
  res: Response,
  event: string,
  fields: Record<string, unknown> = {},
  level: Level = "warn"
): void {
  log(level, `security:${event}`, {
    ...requestFields(req, res),
    userAgent: req.get("user-agent")?.slice(0, 200),
    ...fields,
  });
}
