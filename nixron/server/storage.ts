import {
  categories, tools, upvotes, indexingSettings, indexingQueue, toolImages, keywordVolumes,
  type Category, type InsertCategory, type CategoryTranslation,
  type Tool, type InsertTool,
  type Upvote,
  type ToolWithCategory,
  type IndexingSettings, type IndexingQueueItem, type IndexingQueueItemWithTool,
  type KeywordVolume, type KeywordVolumeWithTool,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, sql, and, ne, inArray, asc, isNull, lte } from "drizzle-orm";

export type CategoryWithToolCount = Category & { toolCount: number };

export interface IStorage {
  getCategories(): Promise<Category[]>;
  getCategoriesWithToolCount(): Promise<CategoryWithToolCount[]>;
  getCategoryBySlug(slug: string): Promise<Category | undefined>;
  createCategory(data: InsertCategory): Promise<Category>;
  updateCategory(id: number, data: Partial<InsertCategory>): Promise<Category | undefined>;
  deleteCategory(id: number): Promise<boolean>;
  updateCategoryOrder(orderedIds: number[]): Promise<void>;

  getTools(includeDrafts?: boolean): Promise<ToolWithCategory[]>;
  getToolById(id: number): Promise<Tool | undefined>;
  getToolBySlug(slug: string): Promise<ToolWithCategory | undefined>;
  getToolsByCategory(categorySlug: string): Promise<ToolWithCategory[]>;
  getRelatedTools(toolId: number, categoryId: number | null, limit?: number): Promise<ToolWithCategory[]>;
  getScheduledToolsDue(): Promise<Tool[]>;
  createTool(data: InsertTool): Promise<Tool>;
  updateTool(id: number, data: Partial<InsertTool>): Promise<Tool | undefined>;
  updateToolTranslations(id: number, translations: Record<string, { tagline: string; description: string }>): Promise<Tool | undefined>;
  mergeToolTranslations(id: number, partial: Record<string, Partial<{ tagline: string; description: string; features: string[]; pros: string[]; cons: string[]; useCases: string[]; pricingDetails: string; faq: string | null; specificCategories: string[] }>>): Promise<Tool | undefined>;
  updateCategoryTranslations(id: number, translations: Record<string, CategoryTranslation>): Promise<Category | undefined>;
  deleteTool(id: number): Promise<boolean>;
  upvoteTool(toolId: number, sessionId: string): Promise<{ upvotes: number; alreadyVoted: boolean }>;
  getToolsForComparison(slug1: string, slug2: string): Promise<{ tool1: ToolWithCategory; tool2: ToolWithCategory } | null>;
  getAllToolsRaw(): Promise<Tool[]>;
  getAllUpvotes(): Promise<Upvote[]>;
  clearAllData(): Promise<void>;
  bulkInsertCategories(data: InsertCategory[]): Promise<Category[]>;
  bulkInsertTools(data: InsertTool[]): Promise<Tool[]>;
  upsertCategory(data: InsertCategory): Promise<Category>;
  upsertTool(data: InsertTool): Promise<Tool>;
  bulkUpdateToolStatus(ids: number[], status: string): Promise<number>;
  bulkDeleteTools(ids: number[]): Promise<number>;
  bulkScheduleTools(ids: number[], publishAt: Date): Promise<number>;

  getIndexingSettings(): Promise<IndexingSettings>;
  updateIndexingSettings(data: Partial<{ dailyLimit: number; isEnabled: boolean; lastRunAt: Date }>): Promise<IndexingSettings>;
  getIndexingQueue(statusFilter?: string): Promise<IndexingQueueItemWithTool[]>;
  addToIndexingQueue(toolId: number, url: string, scheduledAt?: Date): Promise<IndexingQueueItem>;
  bulkAddToIndexingQueue(items: { toolId: number; url: string; scheduledAt?: Date }[]): Promise<IndexingQueueItem[]>;
  updateIndexingQueueItem(id: number, data: Partial<{ status: string; response: string; submittedAt: Date }>): Promise<IndexingQueueItem | undefined>;
  removeFromIndexingQueue(id: number): Promise<boolean>;
  getIndexingStats(): Promise<{ total: number; pending: number; submitted: number; success: number; failed: number; todaySubmitted: number }>;
  getPendingIndexingItems(limit: number): Promise<IndexingQueueItem[]>;

  getImageByFilename(filename: string): Promise<{ data: Buffer; mimeType: string } | undefined>;
  saveImage(filename: string, data: Buffer, mimeType?: string): Promise<void>;
  deleteImage(filename: string): Promise<boolean>;
  getAllImageFilenames(): Promise<string[]>;
  bulkInsertUpvotes(items: { toolId: number; sessionId: string }[]): Promise<void>;

  getKeywordVolumes(): Promise<KeywordVolumeWithTool[]>;
  upsertKeywordVolume(toolId: number, keyword: string, volume: number | null): Promise<KeywordVolume>;
  deleteKeywordVolume(id: number): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  async getCategories(): Promise<Category[]> {
    return db.select().from(categories).orderBy(categories.sortOrder, categories.name);
  }

  async getCategoriesWithToolCount(): Promise<CategoryWithToolCount[]> {
    const rows = await db
      .select({
        category: categories,
        toolCount: sql<number>`cast(count(case when ${tools.status} != 'draft' then 1 end) as int)`,
      })
      .from(categories)
      .leftJoin(tools, eq(categories.id, tools.categoryId))
      .groupBy(categories.id)
      .orderBy(categories.sortOrder, categories.name);

    return rows.map((r) => ({ ...r.category, toolCount: r.toolCount }));
  }

  async getCategoryBySlug(slug: string): Promise<Category | undefined> {
    const [cat] = await db.select().from(categories).where(eq(categories.slug, slug));
    return cat;
  }

  async createCategory(data: InsertCategory): Promise<Category> {
    const [maxRow] = await db.select({ max: sql<number>`coalesce(max(${categories.sortOrder}), -1)` }).from(categories);
    const nextOrder = (maxRow?.max ?? -1) + 1;
    const [cat] = await db.insert(categories).values({ ...data, sortOrder: nextOrder }).returning();
    return cat;
  }

  async updateCategory(id: number, data: Partial<InsertCategory>): Promise<Category | undefined> {
    const [cat] = await db.update(categories).set(data).where(eq(categories.id, id)).returning();
    return cat;
  }

  async deleteCategory(id: number): Promise<boolean> {
    const result = await db.delete(categories).where(eq(categories.id, id)).returning();
    return result.length > 0;
  }

  async updateCategoryOrder(orderedIds: number[]): Promise<void> {
    await db.transaction(async (tx) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.update(categories).set({ sortOrder: i }).where(eq(categories.id, orderedIds[i]));
      }
    });
  }

  async getTools(includeDrafts = false): Promise<ToolWithCategory[]> {
    const query = db
      .select({
        tool: tools,
        category: categories,
      })
      .from(tools)
      .leftJoin(categories, eq(tools.categoryId, categories.id));

    const rows = includeDrafts
      ? await query.orderBy(desc(tools.createdAt))
      : await query.where(ne(tools.status, "draft")).orderBy(desc(tools.createdAt));

    return rows.map((r) => ({ ...r.tool, category: r.category }));
  }

  async getToolById(id: number): Promise<Tool | undefined> {
    const [tool] = await db.select().from(tools).where(eq(tools.id, id));
    return tool;
  }

  async getToolBySlug(slug: string): Promise<ToolWithCategory | undefined> {
    const [row] = await db
      .select({
        tool: tools,
        category: categories,
      })
      .from(tools)
      .leftJoin(categories, eq(tools.categoryId, categories.id))
      .where(eq(tools.slug, slug));

    if (!row) return undefined;
    return { ...row.tool, category: row.category };
  }

  async getToolsByCategory(categorySlug: string): Promise<ToolWithCategory[]> {
    const rows = await db
      .select({
        tool: tools,
        category: categories,
      })
      .from(tools)
      .innerJoin(categories, eq(tools.categoryId, categories.id))
      .where(and(eq(categories.slug, categorySlug), ne(tools.status, "draft")))
      .orderBy(desc(tools.createdAt));

    return rows.map((r) => ({ ...r.tool, category: r.category }));
  }

  async getRelatedTools(toolId: number, categoryId: number | null, limit?: number): Promise<ToolWithCategory[]> {
    const query = db
      .select({
        tool: tools,
        category: categories,
      })
      .from(tools)
      .leftJoin(categories, eq(tools.categoryId, categories.id))
      .where(
        categoryId
          ? and(eq(tools.categoryId, categoryId), ne(tools.id, toolId), ne(tools.status, "draft"))
          : and(ne(tools.id, toolId), ne(tools.status, "draft"))
      )
      .orderBy(desc(tools.upvotes));

    const rows = limit !== undefined ? await query.limit(limit) : await query;

    return rows.map((r) => ({ ...r.tool, category: r.category }));
  }

  async getScheduledToolsDue(): Promise<Tool[]> {
    return db
      .select()
      .from(tools)
      .where(
        and(
          eq(tools.status, "draft"),
          sql`${tools.scheduledPublishAt} IS NOT NULL AND ${tools.scheduledPublishAt} <= NOW()`
        )
      );
  }

  async createTool(data: InsertTool): Promise<Tool> {
    const [tool] = await db.insert(tools).values(data).returning();
    return tool;
  }

  async updateTool(id: number, data: Partial<InsertTool>): Promise<Tool | undefined> {
    const [tool] = await db.update(tools).set(data).where(eq(tools.id, id)).returning();
    return tool;
  }

  async updateToolTranslations(id: number, translations: Record<string, { tagline: string; description: string }>): Promise<Tool | undefined> {
    const [tool] = await db.update(tools).set({ translations }).where(eq(tools.id, id)).returning();
    return tool;
  }

  async mergeToolTranslations(
    id: number,
    partial: Record<string, Partial<{ tagline: string; description: string; features: string[]; pros: string[]; cons: string[]; useCases: string[]; pricingDetails: string; faq: string | null; specificCategories: string[] }>>
  ): Promise<Tool | undefined> {
    const existing = await this.getToolById(id);
    if (!existing) return undefined;
    const current = (existing.translations ?? {}) as Record<string, Record<string, unknown>>;
    const merged: Record<string, Record<string, unknown>> = { ...current };
    for (const [locale, patch] of Object.entries(partial)) {
      const prev = merged[locale] ?? {};
      const next: Record<string, unknown> = { ...prev };
      for (const [key, value] of Object.entries(patch)) {
        if (value === null) {
          delete next[key];
        } else if (value !== undefined) {
          next[key] = value;
        }
      }
      merged[locale] = next;
    }
    const [tool] = await db.update(tools).set({ translations: merged as any }).where(eq(tools.id, id)).returning();
    return tool;
  }

  async updateCategoryTranslations(id: number, translations: Record<string, CategoryTranslation>): Promise<Category | undefined> {
    const [cat] = await db.update(categories).set({ translations }).where(eq(categories.id, id)).returning();
    return cat;
  }

  async deleteTool(id: number): Promise<boolean> {
    await db.delete(indexingQueue).where(eq(indexingQueue.toolId, id));
    await db.delete(upvotes).where(eq(upvotes.toolId, id));
    const result = await db.delete(tools).where(eq(tools.id, id)).returning();
    return result.length > 0;
  }

  async getToolsForComparison(slug1: string, slug2: string): Promise<{ tool1: ToolWithCategory; tool2: ToolWithCategory } | null> {
    const tool1 = await this.getToolBySlug(slug1);
    const tool2 = await this.getToolBySlug(slug2);

    if (!tool1 || !tool2) return null;
    if (tool1.status === "draft" || tool2.status === "draft") return null;
    if (!tool1.categoryId || !tool2.categoryId) return null;
    if (tool1.categoryId !== tool2.categoryId) return null;

    return { tool1, tool2 };
  }

  async getAllToolsRaw(): Promise<Tool[]> {
    return db.select().from(tools).orderBy(tools.id);
  }

  async getAllUpvotes(): Promise<Upvote[]> {
    return db.select().from(upvotes).orderBy(upvotes.id);
  }

  async clearAllData(): Promise<void> {
    await db.delete(upvotes);
    await db.delete(tools);
    await db.delete(categories);
  }

  async bulkInsertCategories(data: InsertCategory[]): Promise<Category[]> {
    if (data.length === 0) return [];
    return db.insert(categories).values(data).returning();
  }

  async bulkInsertTools(data: InsertTool[]): Promise<Tool[]> {
    if (data.length === 0) return [];
    const result: Tool[] = [];
    for (const t of data) {
      const [tool] = await db.insert(tools).values(t).returning();
      result.push(tool);
    }
    return result;
  }

  async upsertCategory(data: InsertCategory): Promise<Category> {
    const [cat] = await db
      .insert(categories)
      .values(data)
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          name: data.name,
          description: data.description,
          icon: data.icon,
        },
      })
      .returning();
    return cat;
  }

  async upsertTool(data: InsertTool): Promise<Tool> {
    const { slug, status, specificCategories, categoryId, upvotes: incomingUpvotes, ...rest } = data;
    const [tool] = await db
      .insert(tools)
      .values(data)
      .onConflictDoUpdate({
        target: tools.slug,
        set: {
          ...rest,
          status: sql<string>`CASE WHEN ${tools.status} != 'draft' THEN ${tools.status} ELSE EXCLUDED.status END`,
          specificCategories: sql<string[]>`COALESCE(${tools.specificCategories}, EXCLUDED.specific_categories)`,
          categoryId: sql<number>`COALESCE(${tools.categoryId}, EXCLUDED.category_id)`,
          upvotes: sql<number>`GREATEST(${tools.upvotes}, EXCLUDED.upvotes)`,
        },
      })
      .returning();
    return tool;
  }

  async upvoteTool(toolId: number, sessionId: string): Promise<{ upvotes: number; alreadyVoted: boolean }> {
    const [existing] = await db
      .select()
      .from(upvotes)
      .where(and(eq(upvotes.toolId, toolId), eq(upvotes.sessionId, sessionId)));

    if (existing) {
      const [tool] = await db.select({ upvotes: tools.upvotes }).from(tools).where(eq(tools.id, toolId));
      return { upvotes: tool?.upvotes ?? 0, alreadyVoted: true };
    }

    await db.insert(upvotes).values({ toolId, sessionId });
    await db.update(tools).set({ upvotes: sql`${tools.upvotes} + 1` }).where(eq(tools.id, toolId));

    const [tool] = await db.select({ upvotes: tools.upvotes }).from(tools).where(eq(tools.id, toolId));
    return { upvotes: tool?.upvotes ?? 0, alreadyVoted: false };
  }

  async bulkUpdateToolStatus(ids: number[], status: string): Promise<number> {
    if (ids.length === 0) return 0;
    const result = await db.update(tools).set({ status, scheduledPublishAt: null }).where(inArray(tools.id, ids)).returning();
    return result.length;
  }

  async bulkDeleteTools(ids: number[]): Promise<number> {
    if (ids.length === 0) return 0;
    await db.delete(indexingQueue).where(inArray(indexingQueue.toolId, ids));
    await db.delete(upvotes).where(inArray(upvotes.toolId, ids));
    const result = await db.delete(tools).where(inArray(tools.id, ids)).returning();
    return result.length;
  }

  async bulkScheduleTools(ids: number[], publishAt: Date): Promise<number> {
    if (ids.length === 0) return 0;
    const result = await db.update(tools).set({ scheduledPublishAt: publishAt }).where(inArray(tools.id, ids)).returning();
    return result.length;
  }

  async getIndexingSettings(): Promise<IndexingSettings> {
    const [existing] = await db.select().from(indexingSettings).limit(1);
    if (existing) return existing;
    const [created] = await db.insert(indexingSettings).values({}).returning();
    return created;
  }

  async updateIndexingSettings(data: Partial<{ dailyLimit: number; isEnabled: boolean; lastRunAt: Date }>): Promise<IndexingSettings> {
    const settings = await this.getIndexingSettings();
    const [updated] = await db.update(indexingSettings).set(data).where(eq(indexingSettings.id, settings.id)).returning();
    return updated;
  }

  async getIndexingQueue(statusFilter?: string): Promise<IndexingQueueItemWithTool[]> {
    const rows = await db
      .select({
        item: indexingQueue,
        toolName: tools.name,
        toolSlug: tools.slug,
      })
      .from(indexingQueue)
      .innerJoin(tools, eq(indexingQueue.toolId, tools.id))
      .orderBy(desc(indexingQueue.createdAt));

    const items = rows.map(r => ({ ...r.item, toolName: r.toolName, toolSlug: r.toolSlug }));
    if (statusFilter) return items.filter(i => i.status === statusFilter);
    return items;
  }

  async addToIndexingQueue(toolId: number, url: string, scheduledAt?: Date): Promise<IndexingQueueItem> {
    const [item] = await db.insert(indexingQueue).values({ toolId, url, scheduledAt: scheduledAt || null }).returning();
    return item;
  }

  async bulkAddToIndexingQueue(items: { toolId: number; url: string; scheduledAt?: Date }[]): Promise<IndexingQueueItem[]> {
    if (items.length === 0) return [];
    const result: IndexingQueueItem[] = [];
    for (const item of items) {
      const [created] = await db.insert(indexingQueue).values({ toolId: item.toolId, url: item.url, scheduledAt: item.scheduledAt || null }).returning();
      result.push(created);
    }
    return result;
  }

  async updateIndexingQueueItem(id: number, data: Partial<{ status: string; response: string; submittedAt: Date }>): Promise<IndexingQueueItem | undefined> {
    const [item] = await db.update(indexingQueue).set(data).where(eq(indexingQueue.id, id)).returning();
    return item;
  }

  async removeFromIndexingQueue(id: number): Promise<boolean> {
    const result = await db.delete(indexingQueue).where(eq(indexingQueue.id, id)).returning();
    return result.length > 0;
  }

  async getIndexingStats(): Promise<{ total: number; pending: number; submitted: number; success: number; failed: number; todaySubmitted: number }> {
    const all = await db.select({ status: indexingQueue.status, submittedAt: indexingQueue.submittedAt }).from(indexingQueue);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return {
      total: all.length,
      pending: all.filter(i => i.status === "pending").length,
      submitted: all.filter(i => i.status === "submitted").length,
      success: all.filter(i => i.status === "success").length,
      failed: all.filter(i => i.status === "failed").length,
      todaySubmitted: all.filter(i => (i.status === "success" || i.status === "submitted") && i.submittedAt && i.submittedAt >= today).length,
    };
  }

  async getPendingIndexingItems(limit: number): Promise<IndexingQueueItem[]> {
    return db
      .select()
      .from(indexingQueue)
      .where(
        and(
          eq(indexingQueue.status, "pending"),
          sql`(${indexingQueue.scheduledAt} IS NULL OR ${indexingQueue.scheduledAt} <= NOW())`
        )
      )
      .orderBy(asc(indexingQueue.scheduledAt), asc(indexingQueue.createdAt))
      .limit(limit);
  }

  async getImageByFilename(filename: string): Promise<{ data: Buffer; mimeType: string } | undefined> {
    const [row] = await db.select({ data: toolImages.data, mimeType: toolImages.mimeType })
      .from(toolImages)
      .where(eq(toolImages.filename, filename));
    return row ? { data: row.data, mimeType: row.mimeType } : undefined;
  }

  async saveImage(filename: string, data: Buffer, mimeType = "image/webp"): Promise<void> {
    await db.insert(toolImages).values({ filename, data, mimeType })
      .onConflictDoUpdate({ target: toolImages.filename, set: { data, mimeType } });
  }

  async deleteImage(filename: string): Promise<boolean> {
    const result = await db.delete(toolImages).where(eq(toolImages.filename, filename));
    return (result.rowCount ?? 0) > 0;
  }

  async getAllImageFilenames(): Promise<string[]> {
    const rows = await db.select({ filename: toolImages.filename }).from(toolImages);
    return rows.map(r => r.filename);
  }

  async bulkInsertUpvotes(items: { toolId: number; sessionId: string }[]): Promise<void> {
    if (items.length === 0) return;
    const BATCH = 100;
    for (let i = 0; i < items.length; i += BATCH) {
      const batch = items.slice(i, i + BATCH);
      await db.insert(upvotes).values(batch).onConflictDoNothing();
    }
  }

  async getKeywordVolumes(): Promise<KeywordVolumeWithTool[]> {
    const rows = await db
      .select({
        keywordVolume: keywordVolumes,
        toolName: tools.name,
      })
      .from(keywordVolumes)
      .leftJoin(tools, eq(keywordVolumes.toolId, tools.id))
      .orderBy(sql`${keywordVolumes.volume} desc nulls last`);
    return rows.map(r => ({
      ...r.keywordVolume,
      toolName: r.toolName || "Unknown",
    }));
  }

  async upsertKeywordVolume(toolId: number, keyword: string, volume: number | null): Promise<KeywordVolume> {
    const existing = await db
      .select()
      .from(keywordVolumes)
      .where(eq(keywordVolumes.toolId, toolId))
      .limit(1);
    if (existing.length > 0) {
      const [updated] = await db
        .update(keywordVolumes)
        .set({ keyword, volume, lastCheckedAt: new Date() })
        .where(eq(keywordVolumes.id, existing[0].id))
        .returning();
      return updated;
    }
    const [created] = await db
      .insert(keywordVolumes)
      .values({ toolId, keyword, volume })
      .returning();
    return created;
  }

  async deleteKeywordVolume(id: number): Promise<boolean> {
    const result = await db.delete(keywordVolumes).where(eq(keywordVolumes.id, id)).returning();
    return result.length > 0;
  }
}

export const storage = new DatabaseStorage();
