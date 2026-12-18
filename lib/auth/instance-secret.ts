import { timingSafeEqual } from "node:crypto";

import { apiError } from "@/lib/api/errors";

export function isMutatingMethod(method: string): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice("Bearer ".length).trim();
  return token || null;
}

/** Returns an error response when the request is not authorized; otherwise null. */
export function rejectUnauthorizedMutation(request: Request): Response | null {
  if (!isMutatingMethod(request.method)) {
    return null;
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== (request.headers.get("host") || new URL(request.url).host))
        return apiError(403, "origin", "Cross-origin writes are disabled");
    } catch {
      return apiError(403, "origin", "Invalid origin");
    }
  }
  const secret = process.env.INSTANCE_SECRET;
  if (!secret) {
    return null;
  }

  const token = extractBearerToken(request);
  if (token && safeEqual(token, secret)) {
    return null;
  }

  return apiError(401, "unauthorized", "Valid Bearer INSTANCE_SECRET required");
}
