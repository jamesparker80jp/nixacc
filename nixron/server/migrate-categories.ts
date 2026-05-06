import { db } from "./db";
import { categories, tools } from "@shared/schema";
import { sql, eq, notInArray } from "drizzle-orm";

const NEW_CATEGORIES = [
  { name: "Chat", slug: "chat", icon: "MessageSquare" },
  { name: "Writing", slug: "writing", icon: "PenTool" },
  { name: "Coding", slug: "coding", icon: "Code" },
  { name: "Marketing", slug: "marketing", icon: "Megaphone" },
  { name: "Productivity", slug: "productivity", icon: "Zap" },
  { name: "Social Media", slug: "social-media", icon: "Share2" },
  { name: "Automation", slug: "automation", icon: "Bot" },
  { name: "Business", slug: "business", icon: "Briefcase" },
  { name: "Learning", slug: "learning", icon: "GraduationCap" },
  { name: "Research", slug: "research", icon: "BookOpen" },
  { name: "Audio", slug: "audio", icon: "Mic" },
  { name: "Music", slug: "music", icon: "Music" },
  { name: "Sales", slug: "sales", icon: "TrendingUp" },
  { name: "Email", slug: "email", icon: "Mail" },
  { name: "Finance", slug: "finance", icon: "DollarSign" },
  { name: "Security", slug: "security", icon: "Shield" },
  { name: "Healthcare", slug: "healthcare", icon: "Heart" },
  { name: "Legal", slug: "legal", icon: "Scale" },
  { name: "Art Generation", slug: "art-generation", icon: "Palette" },
];

const SLUG_MAPPING: Record<string, string> = {
  "chatbots-assistants": "chat",
  "writing-copywriting": "writing",
  "translation-languages": "writing",
  "prompt-tools": "writing",
  "ai-detection": "writing",
  "summarization": "writing",
  "code-development": "coding",
  "spreadsheets-documents": "productivity",
  "presentations": "productivity",
  "automation-agents": "automation",
  "e-commerce": "business",
  "human-resources": "business",
  "project-management": "business",
  "real-estate": "business",
  "customer-support": "business",
  "aggregators-directories": "business",
  "education-learning": "learning",
  "research-analysis": "research",
  "data-analytics": "research",
  "search-knowledge": "research",
  "voice-speech": "audio",
  "audio-music": "music",
  "finance-accounting": "finance",
  "security-privacy": "security",
  "3d-animation": "art-generation",
  "design-ui": "art-generation",
  "avatars-characters": "art-generation",
  "gaming": "art-generation",
  "image": "art-generation",
  "video": "art-generation",
};

const VALID_SLUGS = NEW_CATEGORIES.map(c => c.slug);

export async function migrateCategories() {
  console.log(`Step 1: Upsert ${NEW_CATEGORIES.length} new categories...`);
  for (const cat of NEW_CATEGORIES) {
    await db.insert(categories).values(cat)
      .onConflictDoUpdate({
        target: categories.slug,
        set: { name: cat.name, icon: cat.icon },
      });
  }
  console.log(`  Upserted ${NEW_CATEGORIES.length} categories.`);

  console.log("Step 2: Remap tools from old categories to new...");
  let totalMoved = 0;
  for (const [oldSlug, newSlug] of Object.entries(SLUG_MAPPING)) {
    const oldCats = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, oldSlug));
    const newCats = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, newSlug));
    if (oldCats.length === 0 || newCats.length === 0) continue;

    const result = await db.update(tools)
      .set({ categoryId: newCats[0].id })
      .where(eq(tools.categoryId, oldCats[0].id))
      .returning({ id: tools.id });

    if (result.length > 0) {
      console.log(`  ${oldSlug} → ${newSlug}: ${result.length} tools`);
      totalMoved += result.length;
    }
  }
  console.log(`  Total remapped: ${totalMoved}`);

  console.log("Step 3: Delete old categories...");
  const deleteResult = await db.delete(categories)
    .where(notInArray(categories.slug, VALID_SLUGS))
    .returning({ slug: categories.slug });
  console.log(`  Deleted ${deleteResult.length} old categories.`);

  console.log("Step 4: Clear stale metadata on new/merged categories...");
  const newSlugs = Object.values(SLUG_MAPPING);
  const uniqueNewSlugs = [...new Set(newSlugs)];
  for (const slug of uniqueNewSlugs) {
    await db.update(categories)
      .set({ description: null, metaDescription: null, metaTitle: null })
      .where(eq(categories.slug, slug));
  }
  console.log(`  Cleared metadata on ${uniqueNewSlugs.length} categories.`);

  console.log("Step 5: Verify...");
  const finalCats = await db.select({
    name: categories.name,
    slug: categories.slug,
    toolCount: sql<number>`cast(count(${tools.id}) as int)`,
  })
    .from(categories)
    .leftJoin(tools, eq(categories.id, tools.categoryId))
    .groupBy(categories.id, categories.name, categories.slug)
    .orderBy(categories.name);

  let totalTools = 0;
  for (const cat of finalCats) {
    console.log(`  ${cat.name} (${cat.slug}): ${cat.toolCount} tools`);
    totalTools += cat.toolCount;
  }

  const [orphanResult] = await db.select({
    count: sql<number>`cast(count(*) as int)`,
  }).from(tools).where(sql`${tools.categoryId} IS NULL OR ${tools.categoryId} NOT IN (SELECT id FROM categories)`);
  const orphanCount = orphanResult?.count ?? 0;

  console.log(`\n  Total categories: ${finalCats.length} (expected: ${NEW_CATEGORIES.length})`);
  console.log(`  Total tools assigned: ${totalTools}`);
  console.log(`  Orphaned tools: ${orphanCount}`);

  if (finalCats.length !== NEW_CATEGORIES.length) {
    throw new Error(`Expected ${NEW_CATEGORIES.length} categories, got ${finalCats.length}`);
  }
  if (orphanCount > 0) {
    throw new Error(`Found ${orphanCount} orphaned tools without valid category`);
  }
}

if (import.meta.url.endsWith(process.argv[1]?.replace(/^file:\/\//, "") || "")) {
  migrateCategories()
    .then(() => { console.log("Migration complete."); process.exit(0); })
    .catch((err) => { console.error("Migration failed:", err); process.exit(1); });
}
