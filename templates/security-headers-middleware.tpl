// Created by create-claude-app (security). See DECISIONS.md.
// Security headers for every response and a small rate limiter for the auth endpoints. Do not
// loosen a header to make a feature work; record the reason in DECISIONS.md first.
// Next 16 also accepts this file as proxy.ts; the behaviour is identical.
import { NextResponse, type NextRequest } from "next/server";

// The only process.env read outside lib/env.ts: middleware runs on the edge runtime before
// env validation, and NODE_ENV is set by Next itself.
const isProduction = process.env.NODE_ENV === "production";

const csp = [
  "default-src 'self'",
  // Next's hydration needs inline scripts; dev mode also needs eval. Move to nonces when ready.
  `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const AUTH_PREFIX = "/api/auth";
const WINDOW_MS = 60_000;
const LIMIT = 20;
const hits = new Map<string, { count: number; resetAt: number }>();

function rateLimited(ip: string, now: number): boolean {
  const entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    return false;
  }
  entry.count += 1;
  return entry.count > LIMIT;
}

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith(AUTH_PREFIX)) {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (rateLimited(ip, Date.now())) {
      return new NextResponse("Too many requests", {
        status: 429,
        headers: { "Retry-After": String(WINDOW_MS / 1000) },
      });
    }
  }

  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (isProduction) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload",
    );
  }
  return response;
}

export const config = {
  // Everything except Next internals and static files.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
