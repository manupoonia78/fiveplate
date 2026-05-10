// Retryable Gemini errors are transient server-side conditions: overloaded
// (503), gateway/internal errors (500/502/504), and rate limits (429). The
// SDK surfaces these as Errors whose message embeds the HTTP status, so we
// pattern-match the message rather than depend on a typed status field.
const RETRYABLE_STATUS = [429, 500, 502, 503, 504];
const RETRYABLE_HINTS = /\b(overloaded|unavailable|deadline|timeout|temporar)/i;

function isRetryable(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (RETRYABLE_STATUS.some((s) => msg.includes(`[${s} `) || msg.includes(` ${s} `) || msg.includes(`status: ${s}`))) {
    return true;
  }
  return RETRYABLE_HINTS.test(msg);
}

export type RetryOpts = {
  retries?: number;       // total attempts after the first try
  baseMs?: number;        // initial backoff
  maxMs?: number;         // cap per-attempt sleep
  label?: string;         // for log lines
};

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOpts = {}): Promise<T> {
  const retries = opts.retries ?? 4;
  const base = opts.baseMs ?? 500;
  const max = opts.maxMs ?? 8000;
  const label = opts.label ?? "gemini";

  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      const expo = Math.min(max, base * 2 ** attempt);
      const jitter = Math.random() * expo * 0.3; // up to +30%
      const delay = Math.round(expo + jitter);
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(`[${label}] retryable error (attempt ${attempt + 1}/${retries}), sleeping ${delay}ms — ${reason}`);
      await new Promise((r) => setTimeout(r, delay));
      attempt++;
    }
  }
}
