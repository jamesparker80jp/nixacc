import { db } from "./db";
import { categories, tools } from "@shared/schema";
import { sql } from "drizzle-orm";

const CATEGORIES_DATA = [
  { name: "Chat", slug: "chat", icon: "MessageSquare", sortOrder: 0 },
  { name: "Writing", slug: "writing", icon: "PenTool", sortOrder: 1 },
  { name: "Coding", slug: "coding", icon: "Code", sortOrder: 2 },
  { name: "Marketing", slug: "marketing", icon: "Megaphone", sortOrder: 3 },
  { name: "Productivity", slug: "productivity", icon: "Zap", sortOrder: 4 },
  { name: "Social Media", slug: "social-media", icon: "Share2", sortOrder: 5 },
  { name: "Automation", slug: "automation", icon: "Bot", sortOrder: 6 },
  { name: "Business", slug: "business", icon: "Briefcase", sortOrder: 7 },
  { name: "Learning", slug: "learning", icon: "GraduationCap", sortOrder: 8 },
  { name: "Research", slug: "research", icon: "BookOpen", sortOrder: 9 },
  { name: "Audio", slug: "audio", icon: "Mic", sortOrder: 10 },
  { name: "Music", slug: "music", icon: "Music", sortOrder: 11 },
  { name: "Sales", slug: "sales", icon: "TrendingUp", sortOrder: 12 },
  { name: "Email", slug: "email", icon: "Mail", sortOrder: 13 },
  { name: "Finance", slug: "finance", icon: "DollarSign", sortOrder: 14 },
  { name: "Security", slug: "security", icon: "Shield", sortOrder: 15 },
  { name: "Healthcare", slug: "healthcare", icon: "Heart", sortOrder: 16 },
  { name: "Legal", slug: "legal", icon: "Scale", sortOrder: 17 },
  { name: "Art Generation", slug: "art-generation", icon: "Palette", sortOrder: 18 },
];

export async function seedDatabase() {
  const existingCategories = await db.select().from(categories);

  const expectedSlugs = CATEGORIES_DATA.map(c => c.slug).sort();
  const existingSlugs = existingCategories.map(c => c.slug).sort();

  const allSlugsMatch = existingCategories.length === CATEGORIES_DATA.length &&
    JSON.stringify(existingSlugs) === JSON.stringify(expectedSlugs);

  const sortOrderCorrect = allSlugsMatch && existingCategories.every((ec) => {
    const expected = CATEGORIES_DATA.find((d) => d.slug === ec.slug);
    return expected && ec.sortOrder === expected.sortOrder;
  });

  if (allSlugsMatch && sortOrderCorrect) {
    console.log(`All ${CATEGORIES_DATA.length} categories already seeded, skipping.`);
    return;
  }

  console.log(`Upserting ${CATEGORIES_DATA.length} categories...`);

  for (const cat of CATEGORIES_DATA) {
    await db.insert(categories).values(cat)
      .onConflictDoUpdate({
        target: categories.slug,
        set: { name: cat.name, icon: cat.icon, sortOrder: cat.sortOrder },
      });
  }

  console.log(`Seeded ${CATEGORIES_DATA.length} categories.`);
}
