import { db } from "./db";
import { tools } from "@shared/schema";
import { eq } from "drizzle-orm";

async function fixCursorPricing() {
  const [existing] = await db.select().from(tools).where(eq(tools.slug, "cursor"));
  if (!existing) {
    console.log("[fix-cursor-pricing] No tool with slug 'cursor' found; nothing to do.");
    return;
  }

  if (existing.pricingType === "paid" && existing.hasFreeTrialOption === true) {
    console.log("[fix-cursor-pricing] Cursor already has pricing_type=paid + has_free_trial=true. No-op.");
    return;
  }

  const [updated] = await db
    .update(tools)
    .set({ pricingType: "paid", hasFreeTrialOption: true })
    .where(eq(tools.slug, "cursor"))
    .returning();

  console.log(
    `[fix-cursor-pricing] Updated Cursor (id=${updated.id}): pricing_type=${updated.pricingType}, has_free_trial=${updated.hasFreeTrialOption}`
  );
}

fixCursorPricing()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[fix-cursor-pricing] Failed:", err);
    process.exit(1);
  });
