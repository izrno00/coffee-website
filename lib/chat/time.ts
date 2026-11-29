/**
 * Wait times in words for the rate-limit notice (owner, C3): "in 40 seconds",
 * "in about 3 minutes". Fills `{retryAfter}` in `bot.messages.rateLimited`.
 */
export function formatWait(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) return s === 1 ? "in 1 second" : `in ${s} seconds`;
  const minutes = Math.round(s / 60);
  if (minutes < 60) return minutes === 1 ? "in about a minute" : `in about ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  if (hours < 20) return hours === 1 ? "in about an hour" : `in about ${hours} hours`;
  return "tomorrow";
}

/** Live countdown for the composer: "0:40", "2:05", "1:02:05". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
