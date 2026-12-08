import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { createLogger, logSecurityEvent, requestFields, type Logger } from "./logger.ts";

/** Standard security headers (CSP, HSTS, nosniff, frameguard) and no X-Powered-By. */
export function securityHeaders() {
  return helmet();
}

export interface RateLimitOptions {
  /** Requests allowed per IP in each window (default 1000). */
  limit?: number;
  /** Window length in milliseconds (default 15 minutes). */
  windowMs?: number;
  log?: Logger;
}

/** Per-IP rate limiting; every rejected request is logged as a security event. */
export function rateLimiter({ limit = 1000, windowMs = 15 * 60 * 1000, log = createLogger() }: RateLimitOptions = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req: Request, res: Response) => {
      logSecurityEvent(log, req, res, "rate_limited", { limit, windowMs });
      res.status(429).json({ error: "Too many requests, please try again later" });
    },
  });
}

/** Gives every request an id, returned in the X-Request-Id header and used in every log entry. */
export function requestContext() {
  return (_req: Request, res: Response, next: NextFunction) => {
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    next();
  };
}

export interface RequestLoggerOptions {
  log?: Logger;
  /** Requests slower than this are flagged (default 500 ms, the NFR-1 budget). */
  slowRequestMs?: number;
}

/** Logs every finished request as JSON and flags requests over the NFR-1 time budget. */
export function requestLogger({ log = createLogger(), slowRequestMs = 500 }: RequestLoggerOptions = {}) {
  return (req: Request, res: Response, next: NextFunction) => {
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      const ms = Math.round(Number(process.hrtime.bigint() - start) / 1e5) / 10;
      const fields = { ...requestFields(req, res), status: res.statusCode, ms };
      const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
      log(level, "http:request", fields);
      if (ms > slowRequestMs) log("warn", "perf:slow_request", { ...fields, budgetMs: slowRequestMs });
    });
    next();
  };
}
