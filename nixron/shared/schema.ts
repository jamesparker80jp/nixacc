import { sql, relations } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, boolean, jsonb, customType } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export * from "./models/chat";

export interface CategoryTranslation {
  name: string;
  description: string;
  metaDescription: string;
  metaTitle: string;
}

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  metaDescription: text("meta_description"),
  metaTitle: text("meta_title"),
  icon: text("icon"),
  sortOrder: integer("sort_order").default(0),
  translations: jsonb("translations").$type<Record<string, CategoryTranslation>>(),
});

export const tools = pgTable("tools", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  tagline: text("tagline").notNull(),
  description: text("description").notNull(),
  websiteUrl: text("website_url").notNull(),
  screenshotUrl: text("screenshot_url"),
  screenshots: text("screenshots").array(),
  logoUrl: text("logo_url"),
  pricingType: text("pricing_type").notNull().default("free"),
  pricingDetails: text("pricing_details"),
  hasFreeTrialOption: boolean("has_free_trial").default(false),
  features: text("features").array(),
  pros: text("pros").array(),
  cons: text("cons").array(),
  useCases: text("use_cases").array(),
  specificCategories: text("specific_categories").array(),

  faq: text("faq"),
  redditInsights: text("reddit_insights"),
  redditInsightsUpdatedAt: timestamp("reddit_insights_updated_at"),
  lastVerified: timestamp("last_verified").default(sql`CURRENT_TIMESTAMP`),
  categoryId: integer("category_id").references(() => categories.id),
  status: text("status").notNull().default("launched"),
  upvotes: integer("upvotes").notNull().default(0),
  isVerified: boolean("is_verified").notNull().default(false),
  isFeatured: boolean("is_featured").default(false),
  siteBlocked: boolean("site_blocked").default(false),
  suggestedCategory: text("suggested_category"),
  scheduledPublishAt: timestamp("scheduled_publish_at"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  translations: jsonb("translations").$type<Record<string, { tagline: string; description: string; features?: string[]; pros?: string[]; cons?: string[]; useCases?: string[]; pricingDetails?: string; faq?: string; specificCategories?: string[] }>>(),
});


export const upvotes = pgTable("upvotes", {
  id: serial("id").primaryKey(),
  toolId: integer("tool_id").references(() => tools.id).notNull(),
  sessionId: text("session_id").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const categoriesRelations = relations(categories, ({ many }) => ({
  tools: many(tools),
}));

export const toolsRelations = relations(tools, ({ one, many }) => ({
  category: one(categories, {
    fields: [tools.categoryId],
    references: [categories.id],
  }),
  upvoteRecords: many(upvotes),
}));

export const upvotesRelations = relations(upvotes, ({ one }) => ({
  tool: one(tools, {
    fields: [upvotes.toolId],
    references: [tools.id],
  }),
}));

export const indexingSettings = pgTable("indexing_settings", {
  id: serial("id").primaryKey(),
  dailyLimit: integer("daily_limit").notNull().default(10),
  isEnabled: boolean("is_enabled").notNull().default(false),
  lastRunAt: timestamp("last_run_at"),
});

export const indexingQueue = pgTable("indexing_queue", {
  id: serial("id").primaryKey(),
  toolId: integer("tool_id").references(() => tools.id).notNull(),
  url: text("url").notNull(),
  status: text("status").notNull().default("pending"),
  scheduledAt: timestamp("scheduled_at"),
  submittedAt: timestamp("submitted_at"),
  response: text("response"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const indexingQueueRelations = relations(indexingQueue, ({ one }) => ({
  tool: one(tools, {
    fields: [indexingQueue.toolId],
    references: [tools.id],
  }),
}));

const bytea = customType<{ data: Buffer }>({
  dataType() { return "bytea"; },
  toDriver(value: Buffer) { return value; },
  fromDriver(value: unknown) { return value as Buffer; },
});

export const toolImages = pgTable("tool_images", {
  id: serial("id").primaryKey(),
  filename: text("filename").notNull().unique(),
  data: bytea("data").notNull(),
  mimeType: text("mime_type").notNull().default("image/webp"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const keywordVolumes = pgTable("keyword_volumes", {
  id: serial("id").primaryKey(),
  toolId: integer("tool_id").references(() => tools.id).notNull(),
  keyword: text("keyword").notNull(),
  volume: integer("volume"),
  lastCheckedAt: timestamp("last_checked_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const keywordVolumesRelations = relations(keywordVolumes, ({ one }) => ({
  tool: one(tools, {
    fields: [keywordVolumes.toolId],
    references: [tools.id],
  }),
}));

export const insertCategorySchema = createInsertSchema(categories).omit({ id: true });
export const insertToolSchema = createInsertSchema(tools).omit({ id: true, createdAt: true });
export const insertUpvoteSchema = createInsertSchema(upvotes).omit({ id: true, createdAt: true });
export const insertIndexingSettingsSchema = createInsertSchema(indexingSettings).omit({ id: true });
export const insertIndexingQueueSchema = createInsertSchema(indexingQueue).omit({ id: true, createdAt: true });
export const insertKeywordVolumeSchema = createInsertSchema(keywordVolumes).omit({ id: true, lastCheckedAt: true });


export type Category = typeof categories.$inferSelect;
export type InsertCategory = z.infer<typeof insertCategorySchema>;
export type Tool = typeof tools.$inferSelect;
export type InsertTool = z.infer<typeof insertToolSchema>;
export type Upvote = typeof upvotes.$inferSelect;
export type InsertUpvote = z.infer<typeof insertUpvoteSchema>;
export type IndexingSettings = typeof indexingSettings.$inferSelect;
export type InsertIndexingSettings = z.infer<typeof insertIndexingSettingsSchema>;
export type IndexingQueueItem = typeof indexingQueue.$inferSelect;
export type InsertIndexingQueueItem = z.infer<typeof insertIndexingQueueSchema>;

export type KeywordVolume = typeof keywordVolumes.$inferSelect;
export type InsertKeywordVolume = z.infer<typeof insertKeywordVolumeSchema>;


export type ToolWithCategory = Tool & { category: Category | null };
export type IndexingQueueItemWithTool = IndexingQueueItem & { toolName: string; toolSlug: string };
export type KeywordVolumeWithTool = KeywordVolume & { toolName: string };
