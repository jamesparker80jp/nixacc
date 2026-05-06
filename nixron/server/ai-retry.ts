const MAX_RETRIES = parseInt(process.env.AI_RETRY_MAX_RETRIES || "3", 10);
const BASE_DELAY_MS = parseInt(process.env.AI_RETRY_BASE_DELAY_MS || "2000", 10);

interface ErrorShape {
  status?: number;
  error?: { type?: string };
  message?: string;
}

function asErrorShape(err: unknown): ErrorShape | null {
  if (err && typeof err === "object") {
    return err as ErrorShape;
  }
  return null;
}

function isRateLimitError(err: unknown): boolean {
  const e = asErrorShape(err);
  if (!e) return false;
  if (e.status === 429) return true;
  if (e.error?.type === "rate_limit_error") return true;
  if (typeof e.message === "string" && /rate.?limit|too many requests|429/i.test(e.message)) return true;
  return false;
}

function isOverloadedError(err: unknown): boolean {
  const e = asErrorShape(err);
  if (!e) return false;
  if (e.status === 529) return true;
  if (e.error?.type === "overloaded_error") return true;
  if (typeof e.message === "string" && /overloaded|529/i.test(e.message)) return true;
  return false;
}

export async function callWithRetry<T>(
  fn: () => Promise<T>,
  label: string = "AI API call",
  maxRetries: number = MAX_RETRIES
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && (isRateLimitError(err) || isOverloadedError(err))) {
        const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 1000;
        console.warn(`[retry] ${label} attempt ${attempt + 1}/${maxRetries + 1} failed (rate limit/overloaded). Retrying in ${Math.round(delay)}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        throw err;
      }
    }
  }
  throw lastError;
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
