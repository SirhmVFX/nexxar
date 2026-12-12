import { LRUCache } from "lru-cache";
import { NextRequest, NextResponse } from "next/server";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

// In-memory rate limiter using LRU cache
// Each key is `{endpoint}:{ip}`, value tracks request count in the window
const cache = new LRUCache<string, RateLimitEntry>({
  max: 10_000,
  ttl: 60_000, // 1 minute TTL
});

export interface RateLimitConfig {
  /** Max requests per window */
  limit: number;
  /** Window in seconds */
  windowSec: number;
}

const ENDPOINT_CONFIGS: Record<string, RateLimitConfig> = {
  "checkout-reserve": { limit: 20, windowSec: 60 },
  checkin: { limit: 120, windowSec: 60 },
  "webhooks-paystack": { limit: 100, windowSec: 60 },
};

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export function checkRateLimit(
  req: NextRequest,
  endpoint: keyof typeof ENDPOINT_CONFIGS
): { allowed: boolean; remaining: number; resetAt: number } {
  const config = ENDPOINT_CONFIGS[endpoint];
  if (!config) return { allowed: true, remaining: 999, resetAt: 0 };

  const ip = getClientIp(req);
  const key = `${endpoint}:${ip}`;
  const now = Date.now();
  const windowMs = config.windowSec * 1000;

  const existing = cache.get(key);

  if (!existing || now > existing.resetAt) {
    const resetAt = now + windowMs;
    cache.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: config.limit - 1, resetAt };
  }

  if (existing.count >= config.limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  cache.set(key, existing);
  return {
    allowed: true,
    remaining: config.limit - existing.count,
    resetAt: existing.resetAt,
  };
}

export function rateLimitResponse(resetAt: number): NextResponse {
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.ceil((resetAt - Date.now()) / 1000)),
        "X-RateLimit-Reset": String(Math.ceil(resetAt / 1000)),
      },
    }
  );
}
