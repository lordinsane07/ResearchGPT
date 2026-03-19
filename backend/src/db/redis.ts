/**
 * ResearchGPT — Redis Connection
 * ioredis client with caching and token usage helpers.
 */

import dotenv from "dotenv";

dotenv.config();

export async function connectRedis(): Promise<void> {
  // Redis is intentionally disabled for this run.
  console.log("[Redis] Mock mode active — no Redis server required.");
}

// ── Cache helpers ───────────────────────────────────────────────

export async function getCache(key: string): Promise<string | null> {
  return null;
}

export async function setCache(
  key: string,
  value: string,
  ttlSeconds: number = 300
): Promise<void> {
  // no-op
}

// ── Token usage tracking ────────────────────────────────────────

export async function incrementTokenUsage(
  userId: string,
  provider: string,
  inputTokens: number,
  outputTokens: number
): Promise<void> {
  // no-op
}

export async function getTokenUsage(
  userId: string,
  provider: string
): Promise<{ input: number; output: number; calls: number }> {
  return { input: 0, output: 0, calls: 0 };
}

// ── Rate limit helpers ──────────────────────────────────────────

export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; retryAfter: number }> {
  return { allowed: true, remaining: maxRequests, retryAfter: 0 };
}
