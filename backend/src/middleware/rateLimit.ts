/**
 * ResearchGPT — Rate Limiter Middleware
 * Redis-backed token bucket per user.
 * - 60 req/min general API
 * - 10 research queries/hour
 */

import { Request, Response, NextFunction } from "express";
import { checkRateLimit } from "../db/redis.js";

/**
 * General rate limiter: 60 requests per minute per user.
 */
export function generalRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const userId = req.user?.userId || req.ip || "anonymous";
  const key = `rl:general:${userId}`;

  checkRateLimit(key, 60, 60)
    .then(({ allowed, remaining, retryAfter }) => {
      res.setHeader("X-RateLimit-Remaining", remaining.toString());

      if (!allowed) {
        res.setHeader("Retry-After", retryAfter.toString());
        res.status(429).json({
          error: "Too many requests",
          retryAfter,
        });
        return;
      }

      next();
    })
    .catch((err) => {
      // If Redis is down, allow the request (fail open)
      console.warn("[RateLimit] Redis check failed, allowing request:", err.message);
      next();
    });
}

/**
 * Research query rate limiter: 10 queries per hour per user.
 */
export function researchRateLimit(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const userId = req.user?.userId;
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const key = `rl:research:${userId}`;

  checkRateLimit(key, 10, 3600)
    .then(({ allowed, remaining, retryAfter }) => {
      res.setHeader("X-RateLimit-Research-Remaining", remaining.toString());

      if (!allowed) {
        res.setHeader("Retry-After", retryAfter.toString());
        res.status(429).json({
          error: "Research query limit reached (10/hour). Try again later.",
          retryAfter,
        });
        return;
      }

      next();
    })
    .catch((err) => {
      console.warn("[RateLimit] Redis check failed, allowing request:", err.message);
      next();
    });
}
