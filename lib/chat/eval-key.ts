import "server-only";

import { timingSafeEqual } from "node:crypto";

/**
 * The development eval key (C5 section 8, C7): `x-eval-key: $EVAL_SECRET`.
 * Always false in production, so the key can't skip anything there.
 */
export function isEvalRequest(request: Request): boolean {
  const secret = process.env.EVAL_SECRET;
  const given = request.headers.get("x-eval-key");
  if (process.env.NODE_ENV === "production" || !secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
