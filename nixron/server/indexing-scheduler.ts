import { storage } from "./storage";

const INTERVAL_MS = 60 * 60 * 1000;

export async function runIndexingCycle(force = false): Promise<{ processed: number; succeeded: number; failed: number }> {
  const settings = await storage.getIndexingSettings();

  if (!settings.isEnabled && !force) {
    return { processed: 0, succeeded: 0, failed: 0 };
  }

  const stats = await storage.getIndexingStats();
  const remaining = settings.dailyLimit - stats.todaySubmitted;

  if (remaining <= 0) {
    console.log(`[indexing] Daily limit reached (${settings.dailyLimit}). Skipping.`);
    return { processed: 0, succeeded: 0, failed: 0 };
  }

  const pending = await storage.getPendingIndexingItems(remaining);
  if (pending.length === 0) {
    return { processed: 0, succeeded: 0, failed: 0 };
  }

  console.log(`[indexing] Processing ${pending.length} URLs (daily: ${stats.todaySubmitted}/${settings.dailyLimit})...`);

  let succeeded = 0;
  let failed = 0;

  const { submitUrlForIndexing, isGoogleIndexingConfigured } = await import("./google-indexing");

  if (!isGoogleIndexingConfigured()) {
    console.log("[indexing] Google service account not configured. Marking items as failed.");
    for (const item of pending) {
      await storage.updateIndexingQueueItem(item.id, {
        status: "failed",
        response: "GOOGLE_SERVICE_ACCOUNT_KEY not configured",
        submittedAt: new Date(),
      });
      failed++;
    }
    await storage.updateIndexingSettings({ lastRunAt: new Date() });
    return { processed: pending.length, succeeded: 0, failed };
  }

  for (const item of pending) {
    try {
      const result = await submitUrlForIndexing(item.url);
      await storage.updateIndexingQueueItem(item.id, {
        status: result.success ? "success" : "failed",
        response: result.response.slice(0, 2000),
        submittedAt: new Date(),
      });
      if (result.success) {
        succeeded++;
        console.log(`[indexing] ✓ ${item.url}`);
      } else {
        failed++;
        console.log(`[indexing] ✗ ${item.url}: ${result.response.slice(0, 200)}`);
      }
    } catch (err) {
      failed++;
      await storage.updateIndexingQueueItem(item.id, {
        status: "failed",
        response: err instanceof Error ? err.message : String(err),
        submittedAt: new Date(),
      });
      console.log(`[indexing] ✗ ${item.url}: ${err}`);
    }

    await new Promise(r => setTimeout(r, 1000));
  }

  await storage.updateIndexingSettings({ lastRunAt: new Date() });
  console.log(`[indexing] Cycle complete: ${succeeded} succeeded, ${failed} failed`);
  return { processed: pending.length, succeeded, failed };
}

export function startIndexingScheduler() {
  console.log("[indexing] Scheduler started (runs every 60 minutes)");

  setTimeout(() => {
    runIndexingCycle().catch(err => console.error("[indexing] Cycle error:", err));
  }, 30000);

  setInterval(() => {
    runIndexingCycle().catch(err => console.error("[indexing] Cycle error:", err));
  }, INTERVAL_MS);
}
