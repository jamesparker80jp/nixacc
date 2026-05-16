import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { db } from "./db";
import { eq, isNull, sql } from "drizzle-orm";
import path from "path";
import multer from "multer";
import AdmZip from "adm-zip";
import archiver from "archiver";
import { Pool } from "pg";
import { categories, tools, toolImages, upvotes, indexingSettings } from "@shared/schema";

const uploadBackup = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
const uploadScreenshot = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

function applyToolTranslations(tool: any, locale: string): any {
  if (!locale || !tool.translations) return tool;
  const normalizedLocale = locale === "pt-br" ? "pt-BR" : locale;
  const tr = tool.translations[normalizedLocale];
  if (!tr) return tool;
  const result = { ...tool };
  if (tr.tagline) result.tagline = tr.tagline;
  if (tr.description) result.description = tr.description;
  if (tr.features && tr.features.length > 0) result.features = tr.features;
  if (tr.pros && tr.pros.length > 0) result.pros = tr.pros;
  if (tr.cons && tr.cons.length > 0) result.cons = tr.cons;
  if (tr.useCases && tr.useCases.length > 0) result.useCases = tr.useCases;
  if (tr.specificCategories && tr.specificCategories.length > 0) {
    const origLen = tool.specificCategories?.length || 0;
    if (tr.specificCategories.length === origLen) {
      result._originalSpecificCategories = tool.specificCategories;
      result.specificCategories = tr.specificCategories;
    }
  }
  if (tr.pricingDetails) result.pricingDetails = tr.pricingDetails;
  if (tr.faq) result.faq = tr.faq;
  result._locale = locale;
  return result;
}


export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const LOCALES = ["es", "de", "fr", "pt-br"];

  app.get("/screenshots/:filename", async (req, res) => {
    try {
      const image = await storage.getImageByFilename(req.params.filename);
      if (!image) return res.status(404).send("Not found");
      res.set("Content-Type", image.mimeType);
      res.set("Cache-Control", "public, max-age=86400");
      res.send(image.data);
    } catch {
      res.status(500).send("Error");
    }
  });

  function getBaseUrl(req: any): string {
    const proto = req.get("x-forwarded-proto") || req.protocol;
    return `${proto}://${req.get("host")}`;
  }

  app.get("/robots.txt", (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.type("text/plain");
    res.set("Cache-Control", "public, max-age=86400");
    res.send(`User-agent: *
Allow: /
Disallow: /admin/

Sitemap: ${baseUrl}/sitemap.xml
`);
  });

  const ALL_LANGS = ["en", ...LOCALES];
  const CONTENT_TYPES = ["pages", "tools"];
  const STATIC_PAGES = ["", "/privacy-policy"];

  function sitemapHreflangBlock(baseUrl: string, path: string): string {
    const enUrl = `${baseUrl}${path}`;
    let links = `    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />\n`;
    for (const loc of LOCALES) {
      links += `    <xhtml:link rel="alternate" hreflang="${loc === "pt-br" ? "pt-BR" : loc}" href="${baseUrl}/${loc}${path}" />\n`;
    }
    links += `    <xhtml:link rel="alternate" hreflang="x-default" href="${enUrl}" />`;
    return links;
  }

  function sitemapUrlEntryForLang(baseUrl: string, lang: string, path: string, lastmod: string, changefreq = "weekly", priority = "0.7"): string {
    const loc = lang === "en" ? `${baseUrl}${path}` : `${baseUrl}/${lang}${path}`;
    return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n${sitemapHreflangBlock(baseUrl, path)}\n  </url>\n`;
  }

  app.get("/sitemap.xml", async (_req, res) => {
    try {
      const baseUrl = getBaseUrl(_req);
      const now = new Date().toISOString().split("T")[0];
      let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
      xml += `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
      for (const lang of ALL_LANGS) {
        for (const type of CONTENT_TYPES) {
          xml += `  <sitemap>\n    <loc>${baseUrl}/${lang}-${type}-sitemap.xml</loc>\n    <lastmod>${now}</lastmod>\n  </sitemap>\n`;
        }
      }
      xml += `</sitemapindex>`;
      res.type("application/xml; charset=utf-8");
      res.set("Cache-Control", "public, max-age=3600");
      res.send(xml);
    } catch (error) {
      console.error("Sitemap index error:", error);
      res.status(500).send("Error generating sitemap index");
    }
  });

  function parseSitemapFilename(filename: string): { lang: string; type?: string } | null {
    const m = filename.match(/^(.+?)(?:-(.+))?-sitemap\.xml$/);
    if (!m) return null;
    const candidate1 = m[1];
    const candidate2 = m[2];
    if (!candidate2) {
      if (ALL_LANGS.includes(candidate1)) return { lang: candidate1 };
      return null;
    }
    if (ALL_LANGS.includes(candidate1) && CONTENT_TYPES.includes(candidate2)) {
      return { lang: candidate1, type: candidate2 };
    }
    const combinedLang = `${candidate1}-${candidate2}`;
    if (ALL_LANGS.includes(combinedLang)) return { lang: combinedLang };
    return null;
  }

  function parseSitemapWithType(filename: string): { lang: string; type: string } | null {
    for (const lang of ALL_LANGS) {
      for (const type of CONTENT_TYPES) {
        if (filename === `${lang}-${type}-sitemap.xml`) return { lang, type };
      }
    }
    return null;
  }

  app.get("/:filename", async (req, res, next) => {
    const filename = req.params.filename;
    if (!filename.endsWith("-sitemap.xml")) return next();

    try {
      const contentMatch = parseSitemapWithType(filename);
      if (contentMatch) {
        const { lang, type } = contentMatch;
        const baseUrl = getBaseUrl(req);
        const now = new Date().toISOString().split("T")[0];

        let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
        xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n`;

        if (type === "pages") {
          for (const page of STATIC_PAGES) {
            xml += sitemapUrlEntryForLang(baseUrl, lang, page, now, "daily", page === "" ? "1.0" : "0.5");
          }
        } else if (type === "tools") {
          const allTools = await storage.getTools(true);
          for (const tool of allTools) {
            if (tool.status === "draft") continue;
            xml += sitemapUrlEntryForLang(baseUrl, lang, `/tools/${tool.slug}`, now, "weekly", "0.8");
          }
        }

        xml += `</urlset>`;
        res.type("application/xml; charset=utf-8");
        res.set("Cache-Control", "public, max-age=3600");
        return res.send(xml);
      }

      next();
    } catch (error) {
      console.error("Sitemap error:", error);
      res.status(500).send("Error generating sitemap");
    }
  });

  app.get("/api/categories", async (req, res) => {
    try {
      const locale = req.query.locale as string | undefined;
      const applyCatLocale = (cat: any) => {
        if (!locale || !cat.translations) return cat;
        const catLocale = locale === "pt-br" ? "pt-BR" : locale;
        const t = cat.translations?.[catLocale];
        if (!t) return cat;
        return { ...cat, name: t.name || cat.name, description: t.description || cat.description, metaDescription: t.metaDescription || cat.metaDescription, metaTitle: t.metaTitle || cat.metaTitle };
      };
      if (req.query.withToolCount === "true") {
        const categories = await storage.getCategoriesWithToolCount();
        res.json(categories.map(applyCatLocale));
      } else {
        const categories = await storage.getCategories();
        res.json(categories.map(applyCatLocale));
      }
    } catch (error) {
      console.error("Error fetching categories:", error);
      res.status(500).json({ error: "Failed to fetch categories" });
    }
  });

  app.get("/api/categories/:slug", async (req, res) => {
    try {
      const category = await storage.getCategoryBySlug(req.params.slug);
      if (!category) return res.status(404).json({ error: "Category not found" });

      const locale = req.query.locale as string | undefined;
      if (locale && category.translations) {
        const catLocale = locale === "pt-br" ? "pt-BR" : locale;
        const t = (category.translations as Record<string, { name: string; description: string; metaDescription: string; metaTitle: string }>)[catLocale];
        if (t) {
          return res.json({
            ...category,
            name: t.name || category.name,
            description: t.description || category.description,
            metaDescription: t.metaDescription || category.metaDescription,
            metaTitle: t.metaTitle || category.metaTitle,
            _locale: locale,
          });
        }
      }

      res.json(category);
    } catch (error) {
      console.error("Error fetching category:", error);
      res.status(500).json({ error: "Failed to fetch category" });
    }
  });

  app.get("/api/categories/:slug/tools", async (req, res) => {
    try {
      const tools = await storage.getToolsByCategory(req.params.slug);
      const locale = req.query.locale as string | undefined;
      if (locale) {
        return res.json(tools.map((tool) => applyToolTranslations(tool, locale)));
      }
      res.json(tools);
    } catch (error) {
      console.error("Error fetching category tools:", error);
      res.status(500).json({ error: "Failed to fetch tools" });
    }
  });

  app.get("/api/tags", async (req, res) => {
    try {
      const locale = req.query.locale as string | undefined;
      const normalizedLocale = locale === "pt-br" ? "pt-BR" : locale;
      const allTools = await storage.getTools();
      const tagMap = new Map<string, { name: string; slug: string; count: number }>();
      for (const tool of allTools) {
        const translatedTags = normalizedLocale && tool.translations?.[normalizedLocale]?.specificCategories;
        const originalTags = tool.specificCategories;
        const tagsLenMatch = translatedTags && originalTags && (translatedTags as string[]).length === originalTags.length;
        const tags = tagsLenMatch ? (translatedTags as string[]) : originalTags;
        if (tags && originalTags) {
          for (let i = 0; i < originalTags.length; i++) {
            const slug = originalTags[i].toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
            const displayName = tags[i] || originalTags[i];
            if (!tagMap.has(slug)) {
              tagMap.set(slug, { name: displayName, slug, count: 0 });
            } else if (normalizedLocale && translatedTags && tags[i]) {
              tagMap.get(slug)!.name = displayName;
            }
            tagMap.get(slug)!.count++;
          }
        }
      }

      const tags = Array.from(tagMap.values()).sort((a, b) => b.count - a.count);

      res.json(tags);
    } catch (error) {
      console.error("Error fetching tags:", error);
      res.status(500).json({ error: "Failed to fetch tags" });
    }
  });

  app.get("/api/tags/:slug", async (req, res) => {
    try {
      const tagSlug = req.params.slug;
      const locale = req.query.locale as string | undefined;
      const normalizedLocale = locale === "pt-br" ? "pt-BR" : locale;
      const tools = await storage.getTools();
      const matchingTools: typeof tools = [];
      let tagName = "";
      let translatedTagName = "";
      for (const tool of tools) {
        if (tool.specificCategories) {
          for (let i = 0; i < tool.specificCategories.length; i++) {
            const tag = tool.specificCategories[i];
            const slug = tag.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
            if (slug === tagSlug) {
              matchingTools.push(tool);
              if (!tagName) {
                tagName = tag;
                if (normalizedLocale) {
                  const localeSpecCats = tool.translations?.[normalizedLocale]?.specificCategories;
                  if (localeSpecCats && localeSpecCats.length === tool.specificCategories!.length && localeSpecCats[i]) {
                    translatedTagName = localeSpecCats[i];
                  }
                }
              }
              break;
            }
          }
        }
      }
      if (!tagName) return res.status(404).json({ error: "Tag not found" });
      const displayName = translatedTagName || tagName;
      if (locale) {
        return res.json({ name: displayName, slug: tagSlug, tools: matchingTools.map((t: any) => applyToolTranslations(t, locale)) });
      }
      res.json({ name: tagName, slug: tagSlug, tools: matchingTools });
    } catch (error) {
      console.error("Error fetching tag tools:", error);
      res.status(500).json({ error: "Failed to fetch tag tools" });
    }
  });

  app.post("/api/admin/categories", async (req, res) => {
    try {
      const { name, slug, description, metaDescription, metaTitle, icon } = req.body;
      if (!name || !slug) return res.status(400).json({ error: "Name and slug are required" });
      const cat = await storage.createCategory({ name, slug, description: description || null, metaDescription: metaDescription || null, metaTitle: metaTitle || null, icon: icon || null });
      res.json(cat);

      if (cat.description || cat.metaDescription || cat.metaTitle) {
        import("./translator").then(({ translateCategory }) =>
          translateCategory(cat.name, cat.description || "", cat.metaDescription || "", cat.metaTitle || "")
            .then((translations) => storage.updateCategoryTranslations(cat.id, translations))
            .then(() => console.log(`Category "${cat.name}" translated`))
            .catch((err) => console.error(`Category translation failed for "${cat.name}":`, err))
        );
      }
    } catch (error: any) {
      if (error?.code === "23505") return res.status(409).json({ error: "A category with that name or slug already exists" });
      res.status(500).json({ error: "Failed to create category" });
    }
  });

  app.post("/api/admin/categories/generate-meta", async (req, res) => {
    try {
      const { name } = req.body;
      if (!name) return res.status(400).json({ error: "Category name is required" });
      const OpenAI = (await import("openai")).default;
      const openai = new OpenAI({
        apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || "placeholder",
        baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
      });
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You write short SEO copy for Nixron, an AI tools directory. Respond in valid JSON only.

WRITING STYLE (MANDATORY):
- Write like a human, not a marketing bot. Casual but smart.
- Use simple language. Keep sentences under 15 words. Hard limit.
- Be direct. No filler. No fluff. Get to the point.
- Use contractions. Say "it's" not "it is." Say "don't" not "do not."
- A 15-year-old should understand everything you write.
- NEVER use em dashes or double hyphens.

BANNED WORDS AND PHRASES (using any of these = failure):
"dive into", "unleash", "game-changing", "cutting-edge", "innovative", "revolutionize", "streamline", "leverage", "utilize", "robust", "comprehensive", "seamless", "harness", "elevate", "empower", "at the end of the day", "it's important to note", "in today's world", "takes it to the next level", "powerful solution", "best-in-class", "world-class", "next-generation", "state-of-the-art", "discover the best", "explore top", "explore the best", "find the best", "supercharge", "unlock", "transform your"

REPLACEMENTS:
"utilize" -> "use"
"leverage" -> "use"
"robust" -> "solid"
"comprehensive" -> "full"
"seamless" -> "smooth"
"facilitate" -> "help"

BAD EXAMPLE (robotic):
"Discover the best AI video editing tools to streamline your workflow and unleash your creativity."
WHY IT'S BAD: "Discover the best" + "streamline" + "unleash" = three banned phrases. Sounds like every other SEO page.

GOOD EXAMPLE (human):
"AI tools that cut, trim, and add effects to your videos. Some replace editors entirely. Others just speed things up."
WHY IT'S GOOD: Specific. Says what the tools actually do. No hype. Reads like a person wrote it.`,
          },
          {
            role: "user",
            content: `Write SEO copy for the AI tools category "${name}" on Nixron. Return JSON with:

- "description": 1-2 sentences about what tools are in this category and who they help. Be specific about what the tools do, not vague. 120-200 characters. No banned words.
- "metaDescription": SEO meta description under 155 characters. Say what someone will find on this page. No hype words.
- "metaTitle": Page title under 60 characters. Format: "[Category] AI Tools - Compare & Pick | Nixron" or similar. Don't start with "Best" or "Top" every time. Mix it up.
- "icon": One Lucide React icon name for this category (e.g. "Code2", "Palette", "Video", "PenTool", "Bot", "Brain", "Image", "Music", "FileText", "BarChart", "MessageSquare", "Mic", "Camera", "Layers").

Return ONLY valid JSON.`,
          },
        ],
        temperature: 0.8,
        response_format: { type: "json_object" },
      });
      const content = response.choices[0]?.message?.content;
      if (!content) throw new Error("No AI response");
      const parsed = JSON.parse(content);
      res.json({
        description: parsed.description || "",
        metaDescription: parsed.metaDescription || "",
        metaTitle: parsed.metaTitle || "",
        icon: parsed.icon || "",
      });
    } catch (error) {
      console.error("Category meta generation failed:", error);
      res.status(500).json({ error: "Failed to generate category metadata" });
    }
  });

  app.put("/api/admin/categories/reorder", async (req, res) => {
    try {
      const { orderedIds } = req.body;
      if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
        return res.status(400).json({ error: "orderedIds array is required" });
      }
      const uniqueIds = new Set(orderedIds);
      if (uniqueIds.size !== orderedIds.length) {
        return res.status(400).json({ error: "orderedIds must not contain duplicates" });
      }
      const existing = await storage.getCategories();
      const existingIds = new Set(existing.map((c) => c.id));
      if (uniqueIds.size !== existingIds.size) {
        return res.status(400).json({ error: `orderedIds must contain all ${existingIds.size} category IDs` });
      }
      const missing = orderedIds.filter((id: number) => !existingIds.has(id));
      if (missing.length > 0) {
        return res.status(400).json({ error: `Unknown category IDs: ${missing.join(", ")}` });
      }
      await storage.updateCategoryOrder(orderedIds);
      res.json({ success: true });
    } catch (error) {
      console.error("Error reordering categories:", error);
      res.status(500).json({ error: "Failed to reorder categories" });
    }
  });

  app.put("/api/admin/categories/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { name, slug, description, metaDescription, metaTitle, icon } = req.body;
      const updated = await storage.updateCategory(id, { name, slug, description: description || null, metaDescription: metaDescription || null, metaTitle: metaTitle || null, icon: icon || null });
      if (!updated) return res.status(404).json({ error: "Category not found" });
      res.json(updated);
    } catch (error: any) {
      if (error?.code === "23505") return res.status(409).json({ error: "A category with that name or slug already exists" });
      res.status(500).json({ error: "Failed to update category" });
    }
  });

  app.post("/api/admin/categories/translate-all", async (req, res) => {
    try {
      const { translateCategory } = await import("./translator");
      const allCats = await storage.getCategories();
      const forceAll = req.query.force === "true";
      const untranslated = forceAll ? allCats : allCats.filter((c) => !c.translations);

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.flushHeaders();

      let done = 0;
      for (const cat of untranslated) {
        try {
          const translations = await translateCategory(cat.name, cat.description || "", cat.metaDescription || "", cat.metaTitle || "");
          if (Object.keys(translations).length > 0) {
            await storage.updateCategoryTranslations(cat.id, translations);
          }
          done++;
          res.write(`data: ${JSON.stringify({ type: "progress", done, total: untranslated.length, catName: cat.name })}\n\n`);
        } catch (err) {
          console.error(`Failed to translate category ${cat.name}:`, err);
        }
      }

      res.write(`data: ${JSON.stringify({ type: "done", done, total: untranslated.length })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error translating all categories:", error);
      res.status(500).json({ error: "Failed to translate categories" });
    }
  });

  app.post("/api/admin/categories/:id/translate", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const allCats = await storage.getCategories();
      const category = allCats.find((c) => c.id === id);
      if (!category) return res.status(404).json({ error: "Category not found" });

      const { translateCategory } = await import("./translator");
      const translations = await translateCategory(
        category.name,
        category.description || "",
        category.metaDescription || "",
        category.metaTitle || ""
      );

      if (Object.keys(translations).length === 0) {
        return res.status(500).json({ error: "Translation failed" });
      }

      await storage.updateCategoryTranslations(id, translations);
      res.json({ success: true, locales: Object.keys(translations) });
    } catch (error) {
      console.error("Category translation error:", error);
      res.status(500).json({ error: "Failed to translate category" });
    }
  });

  app.delete("/api/admin/categories/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const allTools = await storage.getTools();
      const assigned = allTools.filter((t) => t.categoryId === id);
      if (assigned.length > 0) return res.status(409).json({ error: `Cannot delete: ${assigned.length} tool(s) still use this category` });
      const ok = await storage.deleteCategory(id);
      if (!ok) return res.status(404).json({ error: "Category not found" });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete category" });
    }
  });

  async function clearTranslatedTags(tool: any) {
    if (!tool.translations) return;
    const translations = { ...tool.translations };
    let changed = false;
    for (const locale of Object.keys(translations)) {
      if (translations[locale]?.specificCategories) {
        translations[locale] = { ...translations[locale] };
        delete translations[locale].specificCategories;
        changed = true;
      }
    }
    if (changed) {
      await storage.updateTool(tool.id, { translations });
    }
  }

  async function syncTranslatedTagDelete(tool: any, removedIndices: number[]) {
    if (!tool.translations || removedIndices.length === 0) return;
    const translations = { ...tool.translations };
    let changed = false;
    for (const locale of Object.keys(translations)) {
      const locTags = translations[locale]?.specificCategories;
      if (locTags && Array.isArray(locTags)) {
        const filtered = locTags.filter((_: any, i: number) => !removedIndices.includes(i));
        translations[locale] = { ...translations[locale], specificCategories: filtered.length > 0 ? filtered : undefined };
        if (!translations[locale].specificCategories) delete translations[locale].specificCategories;
        changed = true;
      }
    }
    if (changed) {
      await storage.updateTool(tool.id, { translations });
    }
  }

  app.put("/api/admin/tags/rename", async (req, res) => {
    try {
      const { oldName, newName } = req.body;
      if (!oldName || !newName) return res.status(400).json({ error: "oldName and newName are required" });
      const trimmedNew = newName.trim();
      if (!trimmedNew) return res.status(400).json({ error: "New name cannot be empty" });
      const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
      const oldSlug = slugify(oldName);
      const allTools = await storage.getTools();
      let updated = 0;
      for (const tool of allTools) {
        if (tool.specificCategories) {
          const hasOld = tool.specificCategories.some((t) => slugify(t) === oldSlug);
          if (hasOld) {
            const newTags = tool.specificCategories.map((t) => slugify(t) === oldSlug ? trimmedNew : t);
            const deduped = [...new Set(newTags)];
            await storage.updateTool(tool.id, { specificCategories: deduped });
            await clearTranslatedTags(tool);
            updated++;
          }
        }
      }

      res.json({ success: true, updated });
    } catch (error) {
      console.error("Error renaming tag:", error);
      res.status(500).json({ error: "Failed to rename tag" });
    }
  });

  app.delete("/api/admin/tags/:slug", async (req, res) => {
    try {
      const slugToDelete = req.params.slug;
      const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
      const allTools = await storage.getTools();
      let updated = 0;
      for (const tool of allTools) {
        if (tool.specificCategories) {
          const removedIndices: number[] = [];
          tool.specificCategories.forEach((t, i) => { if (slugify(t) === slugToDelete) removedIndices.push(i); });
          const filtered = tool.specificCategories.filter((t) => slugify(t) !== slugToDelete);
          if (filtered.length !== tool.specificCategories.length) {
            await storage.updateTool(tool.id, { specificCategories: filtered.length > 0 ? filtered : [] });
            await syncTranslatedTagDelete(tool, removedIndices);
            updated++;
          }
        }
      }
      res.json({ success: true, updated });
    } catch (error) {
      console.error("Error deleting tag:", error);
      res.status(500).json({ error: "Failed to delete tag" });
    }
  });


  app.post("/api/admin/tags/cleanup", async (_req, res) => {
    try {
      const TAG_MERGE_MAP: Record<string, string> = {
        "AI Content Writer": "AI Writer",
        "Content Writer": "AI Writer",
        "AI SEO Tool": "AI SEO",
        "SEO Tool": "AI SEO",
        "AI Research Tool": "AI Research",
        "Research Tool": "AI Research",
        "AI Pair Programmer": "Code Generator",
        "AI Writing Assistant": "AI Writer",
        "Writing Assistant": "AI Writer",
        "AI Image Generator": "Image Generator",
        "AI Chatbot": "Chatbot",
        "Text to Image": "Image Generator",
        "AI Workflow Automation": "Workflow Automation",
        "AI for Developers": "Developer Tools",
        "AI Video Generator": "Video Generator",
        "AI Art Generator": "Image Generator",
        "AI Video Editor": "Video Editor",
        "AI Summarizer": "AI Summarizer",
        "Summarizer": "AI Summarizer",
        "AI Chatbot Builder": "Chatbot Builder",
        "AI Image Creator": "Image Generator",
        "AI Task Automation": "Workflow Automation",
        "Task Automation": "Workflow Automation",
        "AI Transcription Tool": "Speech to Text",
        "AI Voice Cloning": "Voice Generator",
        "AI Transcription": "Speech to Text",
        "AI Meeting Notes": "Note Taker",
        "Meeting Notes": "Note Taker",
        "AI Voice to Text": "Speech to Text",
        "Voice to Text": "Speech to Text",
        "AI Code Generator": "Code Generator",
        "Code Assistant": "Code Generator",
        "Photo Editor": "Image Editor",
        "AI Photo Editor": "Image Editor",
        "AI Image Editor": "Image Editor",
        "AI Email Automation": "Email Marketing",
        "Email Automation": "Email Marketing",
        "AI IDE": "Code Generator",
        "Code Autocomplete": "Code Generator",
        "AI Avatar Generator": "AI Avatar",
        "AI Voice Generator": "Voice Generator",
        "Open Source AI Art": "Image Generator",
        "AI Lead Scoring": "Lead Generation",
        "AI Email Marketing": "Email Marketing",
        "AI CRM Tool": "CRM Tool",
        "AI Search Engine": "AI Search",
        "AI Email Writer": "Email Marketing",
        "AI Social Media Writer": "Social Media",
        "AI Coding Assistant": "Code Generator",
        "AI Art Creator": "Image Generator",
        "AI Graphic Design": "Design & UI",
        "AI Note Taker": "Note Taker",
        "AI Writing Helper": "AI Writer",
        "AI Blog Writer": "AI Writer",
        "AI Code Assistant": "Code Generator",
        "AI Concept Art": "Image Generator",
        "AI for Coding": "Code Generator",
        "AI PDF Reader": "PDF AI",
        "AI Research Assistant": "AI Research",
        "AI Code Helper": "Code Generator",
      };

      const mergeMapLower: Record<string, string> = {};
      for (const [key, value] of Object.entries(TAG_MERGE_MAP)) {
        mergeMapLower[key.toLowerCase()] = value;
      }

      const allTools = await storage.getTools();
      let toolsUpdated = 0;
      let tagsChanged = 0;

      for (const tool of allTools) {
        if (!tool.specificCategories || tool.specificCategories.length === 0) continue;
        let changed = false;
        const newTags: string[] = [];
        const seen = new Set<string>();

        for (const tag of tool.specificCategories) {
          const canonical = mergeMapLower[tag.toLowerCase()] || TAG_MERGE_MAP[tag] || tag;
          if (!seen.has(canonical.toLowerCase())) {
            seen.add(canonical.toLowerCase());
            newTags.push(canonical);
            if (canonical !== tag) {
              changed = true;
              tagsChanged++;
            }
          } else {
            changed = true;
            tagsChanged++;
          }
        }

        if (newTags.length > 3) {
          changed = true;
          tagsChanged += newTags.length - 3;
          newTags.length = 3;
        }

        if (changed) {
          await storage.updateTool(tool.id, { specificCategories: newTags });
          await clearTranslatedTags(tool);
          toolsUpdated++;
        }
      }

      res.json({ success: true, toolsUpdated, tagsChanged });
    } catch (error) {
      console.error("Error cleaning up tags:", error);
      res.status(500).json({ error: "Failed to clean up tags" });
    }
  });

  app.post("/api/admin/tags/fix-translations", async (_req, res) => {
    try {
      const allTools = await storage.getTools(true);
      let fixed = 0;
      const fixedSlugs: string[] = [];
      for (const tool of allTools) {
        const en = tool.specificCategories || [];
        if (!tool.translations) continue;
        let hasMismatch = false;
        const newTr = { ...tool.translations } as Record<string, any>;
        for (const locale of Object.keys(newTr)) {
          const trTags = newTr[locale]?.specificCategories;
          if (trTags && Array.isArray(trTags) && trTags.length !== en.length) {
            hasMismatch = true;
            newTr[locale] = { ...newTr[locale] };
            delete newTr[locale].specificCategories;
          }
        }
        if (hasMismatch) {
          await storage.updateTool(tool.id, { translations: newTr });
          fixed++;
          fixedSlugs.push(tool.slug);
          (async () => {
            try {
              const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
              const fresh = await storage.getToolById(tool.id);
              if (!fresh) return;
              const translations = await translateTool({
                name: fresh.name,
                tagline: fresh.tagline,
                description: fresh.description,
                features: fresh.features as string[] | undefined,
                pros: fresh.pros as string[] | undefined,
                cons: fresh.cons as string[] | undefined,
                useCases: fresh.useCases as string[] | undefined,
                pricingDetails: fresh.pricingDetails ?? undefined,
                faq: fresh.faq ?? undefined,
                specificCategories: fresh.specificCategories as string[] | undefined,
              }, [...SUPPORTED_LOCALES]);
              await storage.updateToolTranslations(tool.id, translations);
              console.log(`[fix-translations] Re-translated "${fresh.name}"`);
            } catch (err) {
              console.error(`[fix-translations] Re-translation failed for ${tool.slug}:`, err);
            }
          })();
        }
      }
      res.json({ success: true, fixed, tools: fixedSlugs, retranslating: fixed > 0 });
    } catch (error) {
      console.error("Error fixing translated tags:", error);
      res.status(500).json({ error: "Failed to fix translated tags" });
    }
  });

  app.get("/api/tools", async (req, res) => {
    try {
      const includeDrafts = req.query.includeDrafts === "true";
      const tools = await storage.getTools(includeDrafts);
      res.json(tools);
    } catch (error) {
      console.error("Error fetching tools:", error);
      res.status(500).json({ error: "Failed to fetch tools" });
    }
  });

  app.get("/api/tools/:slug", async (req, res) => {
    try {
      const tool = await storage.getToolBySlug(req.params.slug);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      if (tool.status === "draft") return res.status(404).json({ error: "Tool not found" });

      res.set("Cache-Control", "no-cache");
      const locale = req.query.locale as string | undefined;
      if (locale) {
        return res.json(applyToolTranslations(tool, locale));
      }

      res.json(tool);
    } catch (error) {
      console.error("Error fetching tool:", error);
      res.status(500).json({ error: "Failed to fetch tool" });
    }
  });

  app.get("/api/tools/:slug/related", async (req, res) => {
    try {
      const tool = await storage.getToolBySlug(req.params.slug);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      const related = await storage.getRelatedTools(tool.id, tool.categoryId);
      const currentTags = new Set(tool.specificCategories ?? []);
      related.sort((a, b) => {
        const aOverlap = (a.specificCategories ?? []).filter((tag: string) => currentTags.has(tag)).length;
        const bOverlap = (b.specificCategories ?? []).filter((tag: string) => currentTags.has(tag)).length;
        if (bOverlap !== aOverlap) return bOverlap - aOverlap;
        return b.upvotes - a.upvotes;
      });
      const top4 = related.slice(0, 10);
      res.set("Cache-Control", "no-cache");
      const locale = req.query.locale as string | undefined;
      if (locale) {
        return res.json(top4.map((t: any) => applyToolTranslations(t, locale)));
      }
      res.json(top4);
    } catch (error) {
      console.error("Error fetching related tools:", error);
      res.status(500).json({ error: "Failed to fetch related tools" });
    }
  });

  app.get("/api/compare/:slug1/:slug2", async (req, res) => {
    try {
      const { slug1, slug2 } = req.params;

      if (slug1 === slug2) {
        return res.status(400).json({ error: "Cannot compare a tool with itself" });
      }

      const [canonical1, canonical2] = [slug1, slug2].sort();
      if (canonical1 !== slug1 || canonical2 !== slug2) {
        return res.redirect(301, `/api/compare/${canonical1}/${canonical2}`);
      }

      const result = await storage.getToolsForComparison(slug1, slug2);
      if (!result) {
        return res.status(404).json({ error: "Tools not found or not in the same category" });
      }

      const locale = req.query.locale as string | undefined;
      if (locale) {
        return res.json({
          ...result,
          tool1: applyToolTranslations(result.tool1, locale),
          tool2: applyToolTranslations(result.tool2, locale),
        });
      }

      res.json(result);
    } catch (error) {
      console.error("Error fetching comparison:", error);
      res.status(500).json({ error: "Failed to fetch comparison" });
    }
  });

  app.post("/api/tools/:id/upvote", async (req, res) => {
    try {
      const toolId = parseInt(req.params.id);
      if (isNaN(toolId)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(toolId);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      if (tool.status === "waitlist") return res.status(403).json({ error: "Cannot upvote waitlist tools" });

      const sessionId = req.sessionID || req.ip || "anonymous";
      const result = await storage.upvoteTool(toolId, sessionId);
      res.json(result);
    } catch (error) {
      console.error("Error upvoting tool:", error);
      res.status(500).json({ error: "Failed to upvote" });
    }
  });

  app.post("/api/admin/generate-tool", async (req, res) => {
    try {
      const { domain } = req.body;
      if (!domain || typeof domain !== "string") {
        return res.status(400).json({ error: "Domain is required" });
      }

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });

      const categories = await storage.getCategories();
      const { generateToolFromDomain } = await import("./ai-tool-generator");
      const generated = await generateToolFromDomain(domain.trim(), categories, (progress) => {
        res.write(`data: ${JSON.stringify({ type: "progress", ...progress })}\n\n`);
      });

      if (generated.screenshotBuffer && generated.screenshotUrl) {
        const filename = generated.screenshotUrl.split("/").pop()!;
        await storage.saveImage(filename, generated.screenshotBuffer);
      }
      const { screenshotBuffer, ...resultData } = generated;
      res.write(`data: ${JSON.stringify({ type: "result", data: resultData })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error generating tool:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to generate tool data" });
      } else {
        res.write(`data: ${JSON.stringify({ type: "error", message: error instanceof Error ? error.message : "Failed to generate tool data" })}\n\n`);
        res.end();
      }
    }
  });

  app.post("/api/admin/tools/:id/regenerate", async (req, res) => {
    try {
      const toolId = parseInt(req.params.id);
      const existingTool = await storage.getToolById(toolId);
      if (!existingTool) {
        return res.status(404).json({ error: "Tool not found" });
      }

      const domain = existingTool.websiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });

      const categories = await storage.getCategories();
      const { generateToolFromDomain } = await import("./ai-tool-generator");
      const generated = await generateToolFromDomain(domain, categories, (progress) => {
        res.write(`data: ${JSON.stringify({ type: "progress", ...progress })}\n\n`);
      });

      if (generated.screenshotBuffer && generated.screenshotUrl) {
        const filename = generated.screenshotUrl.split("/").pop()!;
        await storage.saveImage(filename, generated.screenshotBuffer);
      }

      const updatedTool = await storage.updateTool(toolId, {
        name: generated.name,
        tagline: generated.tagline,
        description: generated.description,
        screenshotUrl: generated.screenshotUrl || existingTool.screenshotUrl,
        pricingType: generated.pricingType,
        pricingDetails: generated.pricingDetails,
        hasFreeTrialOption: generated.hasFreeTrialOption,
        features: generated.features,
        pros: generated.pros?.length ? generated.pros : null,
        cons: generated.cons?.length ? generated.cons : null,
        useCases: generated.useCases,
        specificCategories: generated.specificCategories || existingTool.specificCategories,
        status: existingTool.status !== "draft" ? existingTool.status : generated.status,
        siteBlocked: generated.siteBlocked,
      });

      res.write(`data: ${JSON.stringify({ type: "progress", step: "translating", message: "Translating to all languages..." })}\n\n`);
      try {
        const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
        const translations = await translateTool({
          name: updatedTool!.name,
          tagline: updatedTool!.tagline,
          description: updatedTool!.description,
          features: updatedTool!.features as string[] | null,
          pros: updatedTool!.pros as string[] | null,
          cons: updatedTool!.cons as string[] | null,
          useCases: updatedTool!.useCases as string[] | null,
          pricingDetails: updatedTool!.pricingDetails as string | null,
          faq: updatedTool!.faq as string | null,
          specificCategories: updatedTool!.specificCategories as string[] | null,
        }, [...SUPPORTED_LOCALES] as any);
        if (Object.keys(translations).length > 0) {
          await storage.updateToolTranslations(toolId, translations);
        }
        res.write(`data: ${JSON.stringify({ type: "progress", step: "translated", message: "Translations complete" })}\n\n`);
      } catch (trErr) {
        console.error(`Auto-translate failed for regenerated tool ${toolId}:`, trErr);
        res.write(`data: ${JSON.stringify({ type: "progress", step: "translate_failed", message: "Translation failed (tool saved without translations)" })}\n\n`);
      }

      res.write(`data: ${JSON.stringify({ type: "result", data: updatedTool })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error regenerating tool:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to regenerate tool" });
      } else {
        res.write(`data: ${JSON.stringify({ type: "error", message: error instanceof Error ? error.message : "Failed to regenerate tool" })}\n\n`);
        res.end();
      }
    }
  });

  app.post("/api/admin/generate-tools-bulk", async (req, res) => {
    try {
      const { domains } = req.body;
      if (!Array.isArray(domains) || domains.length === 0) {
        return res.status(400).json({ error: "Domains array is required" });
      }

      if (domains.length > 1000) {
        return res.status(400).json({ error: "Maximum 1000 domains per batch" });
      }

      const categories = await storage.getCategories();

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });

      const { batchProcessWithSSE } = await import("./replit_integrations/batch");
      const { generateToolFromDomain } = await import("./ai-tool-generator");
      await batchProcessWithSSE(
        domains,
        async (domain: string) => {
          const result = await generateToolFromDomain(domain.trim(), categories);
          if (result.screenshotBuffer && result.screenshotUrl) {
            const filename = result.screenshotUrl.split("/").pop()!;
            await storage.saveImage(filename, result.screenshotBuffer);
          }
          const { screenshotBuffer, ...resultData } = result;
          return resultData;
        },
        (event) => {
          res.write(`data: ${JSON.stringify(event)}\n\n`);
          const flushable = res as { flush?: () => void };
          if (typeof flushable.flush === "function") flushable.flush();
        },
        { retries: 3, concurrency: 5 }
      );

      res.end();
    } catch (error) {
      console.error("Error bulk generating tools:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to generate tools" });
      }
    }
  });

  app.post("/api/admin/tools/:id/reddit-insights", async (req, res) => {
    try {
      const toolId = parseInt(req.params.id);
      const tool = await storage.getToolById(toolId);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      const domain = tool.websiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");
      const { stepReddit_researchCommunity } = await import("./ai-tool-generator");
      const insights = await stepReddit_researchCommunity(tool.name, domain);

      if (!insights) return res.status(422).json({ error: "No Reddit insights found for this tool" });

      const updated = await storage.updateTool(toolId, {
        redditInsights: insights,
        redditInsightsUpdatedAt: new Date(),
      });

      res.json({ redditInsights: updated?.redditInsights, redditInsightsUpdatedAt: updated?.redditInsightsUpdatedAt });
    } catch (err) {
      console.error("Failed to refresh Reddit insights:", err);
      res.status(500).json({ error: "Failed to refresh Reddit insights" });
    }
  });

  app.post("/api/admin/tools/bulk-publish", async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: "ids array is required" });
      const count = await storage.bulkUpdateToolStatus(ids.map(Number), "launched");
      res.json({ success: true, count });
    } catch (error) {
      console.error("Bulk publish error:", error);
      res.status(500).json({ error: "Failed to bulk publish" });
    }
  });

  app.post("/api/admin/tools/bulk-unpublish", async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: "ids array is required" });
      const count = await storage.bulkUpdateToolStatus(ids.map(Number), "draft");
      res.json({ success: true, count });
    } catch (error) {
      console.error("Bulk unpublish error:", error);
      res.status(500).json({ error: "Failed to bulk unpublish" });
    }
  });

  app.post("/api/admin/tools/bulk-schedule", async (req, res) => {
    try {
      const { ids, publishAt } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: "ids array is required" });
      if (!publishAt) return res.status(400).json({ error: "publishAt is required" });
      const date = new Date(publishAt);
      if (isNaN(date.getTime())) return res.status(400).json({ error: "Invalid date" });
      const count = await storage.bulkScheduleTools(ids.map(Number), date);
      res.json({ success: true, count });
    } catch (error) {
      console.error("Bulk schedule error:", error);
      res.status(500).json({ error: "Failed to bulk schedule" });
    }
  });

  app.post("/api/admin/tools/bulk-delete", async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: "ids array is required" });
      const count = await storage.bulkDeleteTools(ids.map(Number));
      res.json({ success: true, count });
    } catch (error) {
      console.error("Bulk delete error:", error);
      res.status(500).json({ error: "Failed to bulk delete" });
    }
  });

  app.post("/api/admin/tools", async (req, res) => {
    try {
      const toolData = req.body;
      if (!toolData.name || !toolData.slug) {
        return res.status(400).json({ error: "Name and slug are required" });
      }

      const existing = await storage.getToolBySlug(toolData.slug);

      const catSlug = typeof toolData.categorySlug === "string" && toolData.categorySlug.length > 0 && toolData.categorySlug !== "undefined"
        ? toolData.categorySlug
        : "productivity";
      const category = await storage.getCategoryBySlug(catSlug);
      const categoryId = category?.id || null;

      const toolFields = {
        name: toolData.name,
        slug: toolData.slug,
        tagline: toolData.tagline || "",
        description: toolData.description || "",
        websiteUrl: toolData.websiteUrl || "",
        screenshotUrl: (toolData.screenshotUrl && !toolData.screenshotUrl.includes("thum.io") && !toolData.screenshotUrl.includes("image.thum")) ? toolData.screenshotUrl : null,
        screenshots: toolData.screenshots || null,
        logoUrl: toolData.logoUrl || null,
        pricingType: toolData.pricingType || "freemium",
        pricingDetails: toolData.pricingDetails || null,
        hasFreeTrialOption: toolData.hasFreeTrialOption || false,
        features: toolData.features || null,
        pros: Array.isArray(toolData.pros) && toolData.pros.length ? toolData.pros : null,
        cons: Array.isArray(toolData.cons) && toolData.cons.length ? toolData.cons : null,
        useCases: toolData.useCases || null,
        faq: Array.isArray(toolData.faq) && toolData.faq.length ? JSON.stringify(toolData.faq) : null,
        specificCategories: Array.isArray(toolData.specificCategories) ? toolData.specificCategories.slice(0, 4) : null,
        categoryId,
        status: toolData.status || "draft",
        upvotes: typeof toolData.upvotes === "number" ? toolData.upvotes : 0,
        isFeatured: toolData.isFeatured || false,
        siteBlocked: toolData.siteBlocked || false,
        suggestedCategory: toolData.suggestedCategory || null,
      };

      let tool;
      let updated = false;

      if (existing) {
        tool = await storage.updateTool(existing.id, toolFields);
        updated = true;
      } else {
        tool = await storage.createTool(toolFields);
      }

      try {
        const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
        const translations = await translateTool({
          name: tool.name,
          tagline: tool.tagline,
          description: tool.description,
          features: tool.features as string[] | null,
          pros: tool.pros as string[] | null,
          cons: tool.cons as string[] | null,
          useCases: tool.useCases as string[] | null,
          pricingDetails: tool.pricingDetails as string | null,
          faq: tool.faq as string | null,
          specificCategories: tool.specificCategories as string[] | null,
        }, [...SUPPORTED_LOCALES] as any);
        if (Object.keys(translations).length > 0) {
          await storage.updateToolTranslations(tool.id, translations);
        }
      } catch (trErr) {
        console.error(`Auto-translate failed for tool ${tool.slug}:`, trErr);
      }

      res.json({ ...tool, _updated: updated });
    } catch (error) {
      console.error("Error creating tool:", error);
      res.status(500).json({ error: "Failed to create tool" });
    }
  });

  app.put("/api/admin/tools/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const existing = await storage.getToolById(id);
      if (!existing) return res.status(404).json({ error: "Tool not found" });

      const updateData: Record<string, unknown> = {};
      const fields = ["name", "slug", "tagline", "description", "websiteUrl", "screenshotUrl",
        "pricingType", "pricingDetails", "hasFreeTrialOption", "features", "pros", "cons",
        "useCases", "faq", "specificCategories", "status", "isFeatured", "isVerified", "siteBlocked", "upvotes", "suggestedCategory"];

      for (const field of fields) {
        if (req.body[field] !== undefined) {
          if (field === "specificCategories" && Array.isArray(req.body[field])) {
            updateData[field] = req.body[field].slice(0, 4);
          } else if (field === "upvotes") {
            const v = parseInt(req.body[field]);
            if (!isNaN(v) && v >= 0) updateData[field] = v;
          } else if (field === "screenshotUrl") {
            const url = req.body[field];
            if (url && (url.includes("thum.io") || url.includes("image.thum"))) {
              updateData[field] = null;
            } else {
              updateData[field] = url;
            }
          } else {
            updateData[field] = req.body[field];
          }
        }
      }

      if (req.body.categoryId !== undefined) {
        updateData.categoryId = req.body.categoryId;
      } else if (req.body.categorySlug) {
        const category = await storage.getCategoryBySlug(req.body.categorySlug);
        if (category) updateData.categoryId = category.id;
      }

      const tool = await storage.updateTool(id, updateData);

      const translatableFields = ["tagline", "description", "features", "pros", "cons", "useCases", "pricingDetails", "faq", "specificCategories"];
      const hasTranslatableChange = translatableFields.some(f => updateData[f] !== undefined);

      if (hasTranslatableChange && existing.translations && Object.keys(existing.translations).length > 0) {
        (async () => {
          try {
            const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
            const updatedTool = await storage.getToolById(id);
            if (!updatedTool) return;
            const translations = await translateTool({
              name: updatedTool.name,
              tagline: updatedTool.tagline,
              description: updatedTool.description,
              features: updatedTool.features as string[] | undefined,
              pros: updatedTool.pros as string[] | undefined,
              cons: updatedTool.cons as string[] | undefined,
              useCases: updatedTool.useCases as string[] | undefined,
              pricingDetails: updatedTool.pricingDetails ?? undefined,
              faq: updatedTool.faq ?? undefined,
              specificCategories: updatedTool.specificCategories as string[] | undefined,
            }, [...SUPPORTED_LOCALES]);
            await storage.updateTool(id, { translations });
            console.log(`[translate] Auto re-translated tool "${updatedTool.name}" after admin edit`);
          } catch (err) {
            console.error(`[translate] Auto re-translation failed for tool ${id}:`, err);
          }
        })();
      }

      res.json(tool);
    } catch (error) {
      console.error("Error updating tool:", error);
      res.status(500).json({ error: "Failed to update tool" });
    }
  });

  app.patch("/api/admin/tools/:id/verify", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });
      const existing = await storage.getToolById(id);
      if (!existing) return res.status(404).json({ error: "Tool not found" });
      const newValue = !existing.isVerified;
      const tool = await storage.updateTool(id, { isVerified: newValue });
      res.json(tool);
    } catch (error) {
      console.error("Error toggling verified:", error);
      res.status(500).json({ error: "Failed to toggle verified status" });
    }
  });

  app.post("/api/admin/tools/:id/generate-faq/preview", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      const { rawText } = req.body as { rawText?: string };
      if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
        return res.status(400).json({ error: "rawText is required" });
      }

      const lines = rawText
        .split(/\n/)
        .map((l) => l.replace(/^[\s\-\*\•\d]+[\.\):]?\s*/, "").trim())
        .filter((l) => l.length > 10 && l.includes(" "));

      if (lines.length === 0) {
        return res.status(400).json({ error: "No valid questions found. Paste one question per line." });
      }

      const { stepFAQ_fromQuestions } = await import("./ai-tool-generator");
      const domain = tool.websiteUrl
        ? tool.websiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")
        : tool.slug;

      const faqs = await stepFAQ_fromQuestions(
        tool.name,
        domain,
        tool.description || "",
        lines,
        tool.pricingType || "paid",
        tool.pricingDetails || "",
        Boolean(tool.hasFreeTrialOption)
      );

      if (faqs.length === 0) {
        return res.status(500).json({ error: "AI returned no answers. Try again." });
      }

      res.json({ faq: faqs, count: faqs.length });
    } catch (error) {
      console.error("Error generating FAQ preview:", error);
      res.status(500).json({ error: "Failed to generate FAQ preview" });
    }
  });

  app.post("/api/admin/tools/:id/generate-faq/single", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      const { question } = req.body as { question?: string };
      if (!question || typeof question !== "string" || !question.trim()) {
        return res.status(400).json({ error: "question is required" });
      }

      const { stepFAQ_fromQuestions } = await import("./ai-tool-generator");
      const domain = tool.websiteUrl
        ? tool.websiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")
        : tool.slug;

      const faqs = await stepFAQ_fromQuestions(
        tool.name,
        domain,
        tool.description || "",
        [question.trim()],
        tool.pricingType || "paid",
        tool.pricingDetails || "",
        Boolean(tool.hasFreeTrialOption)
      );

      if (faqs.length === 0) {
        return res.status(500).json({ error: "AI returned no answer. Try again." });
      }

      res.json({ faq: faqs[0] });
    } catch (error) {
      console.error("Error regenerating single FAQ:", error);
      res.status(500).json({ error: "Failed to regenerate FAQ answer" });
    }
  });

  app.put("/api/admin/tools/:id/faq", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      const { faq } = req.body as { faq?: unknown };
      if (!Array.isArray(faq) || faq.length === 0) {
        return res.status(400).json({ error: "faq must be a non-empty array" });
      }

      const faqJson = JSON.stringify(faq);
      const updatedTool = await storage.updateTool(id, { faq: faqJson });

      res.json({ faq, count: faq.length });

      setImmediate(async () => {
        try {
          const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
          const translations = await translateTool({
            name: updatedTool.name,
            tagline: updatedTool.tagline,
            description: updatedTool.description,
            features: updatedTool.features as string[] | null,
            pros: updatedTool.pros as string[] | null,
            cons: updatedTool.cons as string[] | null,
            useCases: updatedTool.useCases as string[] | null,
            pricingDetails: updatedTool.pricingDetails as string | null,
            faq: faqJson,
            specificCategories: updatedTool.specificCategories as string[] | null,
          }, [...SUPPORTED_LOCALES] as any);
          if (Object.keys(translations).length > 0) {
            await storage.updateToolTranslations(id, translations);
            console.log(`[faq] Re-translated tool "${updatedTool.name}" after FAQ save`);
          }
        } catch (trErr) {
          console.error(`[faq] Auto re-translate failed for tool ${id}:`, trErr);
        }
      });
    } catch (error) {
      console.error("Error saving FAQ:", error);
      res.status(500).json({ error: "Failed to save FAQ" });
    }
  });

  app.post("/api/admin/tools/:id/generate-faq", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      const { rawText } = req.body as { rawText?: string };
      if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
        return res.status(400).json({ error: "rawText is required" });
      }

      const lines = rawText
        .split(/\n/)
        .map((l) => l.replace(/^[\s\-\*\•\d]+[\.\):]?\s*/, "").trim())
        .filter((l) => l.length > 10 && l.includes(" "));

      if (lines.length === 0) {
        return res.status(400).json({ error: "No valid questions found. Paste one question per line." });
      }

      const { stepFAQ_fromQuestions } = await import("./ai-tool-generator");
      const domain = tool.websiteUrl
        ? tool.websiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")
        : tool.slug;

      const faqs = await stepFAQ_fromQuestions(
        tool.name,
        domain,
        tool.description || "",
        lines,
        tool.pricingType || "paid",
        tool.pricingDetails || "",
        Boolean(tool.hasFreeTrialOption)
      );

      if (faqs.length === 0) {
        return res.status(500).json({ error: "AI returned no answers. Try again." });
      }

      const faqJson = JSON.stringify(faqs);
      const updatedTool = await storage.updateTool(id, { faq: faqJson });

      res.json({ faq: faqs, count: faqs.length });

      // Fire-and-forget: translate ONLY the FAQ and merge into existing translations
      setImmediate(async () => {
        try {
          const { translateFaqOnly, SUPPORTED_LOCALES } = await import("./translator");
          const faqTranslations = await translateFaqOnly(updatedTool.name, faqJson, [...SUPPORTED_LOCALES] as any);
          if (Object.keys(faqTranslations).length > 0) {
            await storage.mergeToolTranslations(id, faqTranslations);
            console.log(`[faq] Translated FAQ-only for tool "${updatedTool.name}" into ${Object.keys(faqTranslations).length} locale(s)`);
          }
        } catch (trErr) {
          console.error(`[faq] FAQ-only translate failed for tool ${id}:`, trErr);
        }
      });
    } catch (error) {
      console.error("Error generating FAQ from questions:", error);
      res.status(500).json({ error: "Failed to generate FAQ" });
    }
  });

  app.patch("/api/admin/tools/:id/faq/:index", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const index = parseInt(req.params.index);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });
      if (isNaN(index) || index < 0) return res.status(400).json({ error: "Invalid FAQ index" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      if (!tool.faq) return res.status(400).json({ error: "Tool has no FAQ" });

      let faqArr: Array<{ q: string; a: string; video?: { url: string; title: string } | null }>;
      try {
        faqArr = JSON.parse(tool.faq as string);
      } catch {
        return res.status(400).json({ error: "Existing FAQ is malformed" });
      }

      if (index >= faqArr.length) {
        return res.status(400).json({ error: `FAQ index ${index} out of range (0–${faqArr.length - 1})` });
      }

      const { a } = req.body as { a?: string };
      if (typeof a !== "string" || !a.trim()) {
        return res.status(400).json({ error: "a (answer) must be a non-empty string" });
      }

      faqArr[index] = { ...faqArr[index], a: a.trim() };
      const faqJson = JSON.stringify(faqArr);
      const updatedTool = await storage.updateTool(id, { faq: faqJson });

      res.json({ faq: faqArr[index], index, count: faqArr.length });

      setImmediate(async () => {
        try {
          const { translateFaqOnly, SUPPORTED_LOCALES } = await import("./translator");
          const faqTranslations = await translateFaqOnly(updatedTool.name, faqJson, [...SUPPORTED_LOCALES] as any);
          if (Object.keys(faqTranslations).length > 0) {
            await storage.mergeToolTranslations(id, faqTranslations);
            console.log(`[faq] Re-translated FAQ after item edit for tool "${updatedTool.name}"`);
          }
        } catch (trErr) {
          console.error(`[faq] FAQ re-translate failed for tool ${id}:`, trErr);
        }
      });
    } catch (error) {
      console.error("Error patching FAQ item:", error);
      res.status(500).json({ error: "Failed to update FAQ item" });
    }
  });

  app.delete("/api/admin/tools/:id/faq", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });
      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      const updatedTool = await storage.updateTool(id, { faq: null });
      res.json({ success: true });

      // Drop FAQ from each locale's translations without touching the other fields (no AI call needed)
      setImmediate(async () => {
        try {
          const { SUPPORTED_LOCALES } = await import("./translator");
          const partial: Record<string, { faq: null }> = {};
          for (const locale of SUPPORTED_LOCALES) partial[locale] = { faq: null };
          await storage.mergeToolTranslations(id, partial);
          console.log(`[faq] Cleared FAQ from translations for tool "${updatedTool.name}"`);
        } catch (trErr) {
          console.error(`[faq] Clearing FAQ translations failed for tool ${id}:`, trErr);
        }
      });
    } catch (error) {
      console.error("Error clearing FAQ:", error);
      res.status(500).json({ error: "Failed to clear FAQ" });
    }
  });

  app.delete("/api/admin/tools/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const deleted = await storage.deleteTool(id);
      if (!deleted) return res.status(404).json({ error: "Tool not found" });

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting tool:", error);
      res.status(500).json({ error: "Failed to delete tool" });
    }
  });

  app.post("/api/admin/tools/translate-all", async (req, res) => {
    try {
      const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
      const allTools = await storage.getAllToolsRaw();
      const forceAll = req.query.force === "true";
      const untranslated = forceAll
        ? allTools
        : allTools.filter((t) => !t.translations);

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.flushHeaders();

      let done = 0;
      for (const tool of untranslated) {
        try {
          const translations = await translateTool({
            name: tool.name,
            tagline: tool.tagline,
            description: tool.description,
            features: tool.features as string[] | null,
            pros: tool.pros as string[] | null,
            cons: tool.cons as string[] | null,
            useCases: tool.useCases as string[] | null,
            pricingDetails: tool.pricingDetails as string | null,
            faq: tool.faq as string | null,
            specificCategories: tool.specificCategories as string[] | null,
          }, [...SUPPORTED_LOCALES] as any);
          if (Object.keys(translations).length > 0) {
            await storage.updateToolTranslations(tool.id, translations);
          }
          done++;
          res.write(`data: ${JSON.stringify({ type: "progress", done, total: untranslated.length, toolName: tool.name })}\n\n`);
        } catch (err) {
          console.error(`Failed to translate tool ${tool.name}:`, err);
        }
      }

      res.write(`data: ${JSON.stringify({ type: "done", done, total: untranslated.length })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error translating all tools:", error);
      res.status(500).json({ error: "Failed to translate tools" });
    }
  });

  app.post("/api/admin/tools/:id/translate", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
      const translations = await translateTool({
        name: tool.name,
        tagline: tool.tagline,
        description: tool.description,
        features: tool.features as string[] | null,
        pros: tool.pros as string[] | null,
        cons: tool.cons as string[] | null,
        useCases: tool.useCases as string[] | null,
        pricingDetails: tool.pricingDetails as string | null,
        faq: tool.faq as string | null,
        specificCategories: tool.specificCategories as string[] | null,
      }, [...SUPPORTED_LOCALES] as any);

      if (Object.keys(translations).length === 0) {
        return res.status(500).json({ error: "Translation failed — no results returned" });
      }

      await storage.updateToolTranslations(id, translations);
      res.json({ success: true, locales: Object.keys(translations) });
    } catch (error) {
      console.error("Error translating tool:", error);
      res.status(500).json({ error: "Failed to translate tool" });
    }
  });

  app.post("/api/admin/tools/:id/publish", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });
      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      const updated = await storage.updateTool(id, { status: "launched", scheduledPublishAt: null });
      res.json(updated);
    } catch (error) {
      console.error("Error publishing tool:", error);
      res.status(500).json({ error: "Failed to publish tool" });
    }
  });

  app.post("/api/admin/tools/:id/unpublish", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });
      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      const updated = await storage.updateTool(id, { status: "draft", scheduledPublishAt: null });
      res.json(updated);
    } catch (error) {
      console.error("Error unpublishing tool:", error);
      res.status(500).json({ error: "Failed to unpublish tool" });
    }
  });

  app.post("/api/admin/tools/:id/schedule", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });
      const { publishAt } = req.body;
      if (!publishAt) return res.status(400).json({ error: "publishAt date is required" });
      const scheduledDate = new Date(publishAt);
      if (isNaN(scheduledDate.getTime())) return res.status(400).json({ error: "Invalid date format" });
      if (scheduledDate <= new Date()) return res.status(400).json({ error: "Scheduled date must be in the future" });
      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });
      const updated = await storage.updateTool(id, { status: "draft", scheduledPublishAt: scheduledDate });
      res.json(updated);
    } catch (error) {
      console.error("Error scheduling tool:", error);
      res.status(500).json({ error: "Failed to schedule tool" });
    }
  });

  app.post("/api/admin/tools/:id/make", async (req, res) => {
    try {
      const toolId = parseInt(req.params.id);
      const existingTool = await storage.getToolById(toolId);
      if (!existingTool) {
        return res.status(404).json({ error: "Tool not found" });
      }

      const { rawContent } = req.body;
      if (!rawContent || typeof rawContent !== "string" || rawContent.trim().length < 50) {
        return res.status(400).json({ error: "Raw content is required (minimum 50 characters)" });
      }

      const domain = existingTool.websiteUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });

      const categories = await storage.getCategories();
      const { generateToolFromRawContent } = await import("./ai-tool-generator");
      const generated = await generateToolFromRawContent(domain, rawContent.trim(), categories, (progress) => {
        res.write(`data: ${JSON.stringify({ type: "progress", ...progress })}\n\n`);
      });

      const updatedTool = await storage.updateTool(toolId, {
        name: generated.name,
        tagline: generated.tagline,
        description: generated.description,
        pricingType: generated.pricingType,
        pricingDetails: generated.pricingDetails,
        hasFreeTrialOption: generated.hasFreeTrialOption,
        features: generated.features,
        pros: generated.pros?.length ? generated.pros : null,
        cons: generated.cons?.length ? generated.cons : null,
        useCases: generated.useCases,
        specificCategories: generated.specificCategories,

        categorySlug: generated.categorySlug,
        suggestedCategory: generated.suggestedCategory || null,
        status: generated.status,
        siteBlocked: false,
      });

      res.write(`data: ${JSON.stringify({ type: "progress", step: "translating", message: "Translating to all languages..." })}\n\n`);
      try {
        const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
        const translations = await translateTool({
          name: updatedTool!.name,
          tagline: updatedTool!.tagline,
          description: updatedTool!.description,
          features: updatedTool!.features as string[] | null,
          pros: updatedTool!.pros as string[] | null,
          cons: updatedTool!.cons as string[] | null,
          useCases: updatedTool!.useCases as string[] | null,
          pricingDetails: updatedTool!.pricingDetails as string | null,
          faq: updatedTool!.faq as string | null,
          specificCategories: updatedTool!.specificCategories as string[] | null,
        }, [...SUPPORTED_LOCALES] as any);
        if (Object.keys(translations).length > 0) {
          await storage.updateToolTranslations(toolId, translations);
        }
        res.write(`data: ${JSON.stringify({ type: "progress", step: "translated", message: "Translations complete" })}\n\n`);
      } catch (trErr) {
        console.error(`Auto-translate failed for made tool ${toolId}:`, trErr);
        res.write(`data: ${JSON.stringify({ type: "progress", step: "translate_failed", message: "Translation failed (tool saved without translations)" })}\n\n`);
      }

      res.write(`data: ${JSON.stringify({ type: "result", data: updatedTool })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error making tool from raw content:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: error instanceof Error ? error.message : "Failed to process raw content" });
      } else {
        res.write(`data: ${JSON.stringify({ type: "error", message: error instanceof Error ? error.message : "Failed to process raw content" })}\n\n`);
        res.end();
      }
    }
  });

  app.post("/api/admin/tools/:id/upload-screenshot", uploadScreenshot.single("screenshot"), async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      if (!req.file) return res.status(400).json({ error: "No image uploaded" });

      const sharp = (await import("sharp")).default;

      if (tool.screenshotUrl) {
        const oldFilename = path.basename(tool.screenshotUrl);
        await storage.deleteImage(oldFilename);
      }

      const fileName = `${tool.slug}-${Date.now()}.webp`;

      const webpBuffer = await sharp(req.file.buffer)
        .resize(800, 500, { fit: "cover", position: "top" })
        .webp({ quality: 65 })
        .toBuffer();

      await storage.saveImage(fileName, webpBuffer);
      const screenshotUrl = `/screenshots/${fileName}`;
      await storage.updateTool(id, { screenshotUrl });

      res.json({ screenshotUrl });
    } catch (error) {
      console.error("Error uploading screenshot:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to upload screenshot" });
      }
    }
  });

  app.delete("/api/admin/tools/:id/screenshot", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) return res.status(400).json({ error: "Invalid tool ID" });

      const tool = await storage.getToolById(id);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      if (tool.screenshotUrl) {
        const filename = path.basename(tool.screenshotUrl);
        await storage.deleteImage(filename);
      }

      await storage.updateTool(id, { screenshotUrl: null });
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting screenshot:", error);
      res.status(500).json({ error: "Failed to delete screenshot" });
    }
  });

  app.post("/api/admin/cleanup-placeholder-screenshots", async (_req, res) => {
    try {
      const updateResult = await db.execute(
        sql`UPDATE tools SET screenshot_url = NULL
            WHERE screenshot_url IN (
              SELECT '/screenshots/' || filename FROM tool_images WHERE length(data) IN (790, 798, 2908)
            )`
      );

      const deleteResult = await db.execute(
        sql`DELETE FROM tool_images WHERE length(data) IN (790, 798, 2908)`
      );

      const cleared = Number(updateResult.rowCount) || 0;
      const deleted = Number(deleteResult.rowCount) || 0;
      console.log(`[cleanup] Cleared ${cleared} placeholder screenshot_url values, deleted ${deleted} placeholder images`);

      res.json({ cleared, deleted });
    } catch (error) {
      console.error("Error cleaning up placeholder screenshots:", error);
      res.status(500).json({ error: "Failed to clean up placeholder screenshots" });
    }
  });

  app.get("/api/admin/seo/status", async (_req, res) => {
    const { isSeRankingConfigured } = await import("./seranking");
    res.json({ configured: isSeRankingConfigured() });
  });

  app.get("/api/admin/seo/volumes", async (_req, res) => {
    try {
      const volumes = await storage.getKeywordVolumes();
      res.json(volumes);
    } catch (error: any) {
      console.error("Error fetching keyword volumes:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/seo/fetch-volumes", async (_req, res) => {
    try {
      const { isSeRankingConfigured, fetchKeywordVolumes } = await import("./seranking");
      if (!isSeRankingConfigured()) {
        return res.status(400).json({ error: "SERANKING_API_KEY is not configured. Add it in Secrets." });
      }

      const allTools = await storage.getAllToolsRaw();
      const publishedTools = allTools.filter(t => t.status !== "draft");
      if (publishedTools.length === 0) {
        return res.json({ updated: 0, message: "No published tools found" });
      }

      const keywords = publishedTools.map(t => t.name);
      const results = await fetchKeywordVolumes(keywords);

      const resultMap = new Map(results.map(r => [r.keyword.toLowerCase(), r.volume]));

      let updated = 0;
      for (const tool of publishedTools) {
        const volume = resultMap.get(tool.name.toLowerCase()) ?? null;
        await storage.upsertKeywordVolume(tool.id, tool.name, volume);
        updated++;
      }

      res.json({ updated, message: `Fetched volumes for ${updated} tools` });
    } catch (error: any) {
      console.error("Error fetching SE Ranking volumes:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/admin/seo/fetch-single/:toolId", async (req, res) => {
    try {
      const { isSeRankingConfigured, fetchKeywordVolumes } = await import("./seranking");
      if (!isSeRankingConfigured()) {
        return res.status(400).json({ error: "SERANKING_API_KEY is not configured" });
      }

      const toolId = parseInt(req.params.toolId);
      if (isNaN(toolId) || toolId <= 0) return res.status(400).json({ error: "Invalid tool ID" });
      const tool = await storage.getToolById(toolId);
      if (!tool) return res.status(404).json({ error: "Tool not found" });

      const results = await fetchKeywordVolumes([tool.name]);
      const volume = results.length > 0 ? results[0].volume : null;
      const record = await storage.upsertKeywordVolume(tool.id, tool.name, volume);
      res.json(record);
    } catch (error: any) {
      console.error("Error fetching single volume:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.delete("/api/admin/seo/volumes/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id) || id <= 0) return res.status(400).json({ error: "Invalid ID" });
      const deleted = await storage.deleteKeywordVolume(id);
      res.json({ success: deleted });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/admin/export", async (_req, res) => {
    try {
      const allCategories = await storage.getCategories();
      const allTools = await storage.getAllToolsRaw();
      const allUpvotes = await storage.getAllUpvotes();

      const categoryMap: Record<number, string> = {};
      for (const cat of allCategories) {
        categoryMap[cat.id] = cat.slug;
      }

      const toolsWithCategorySlug = allTools.map((t) => ({
        ...t,
        categorySlug: t.categoryId ? categoryMap[t.categoryId] || null : null,
      }));

      const idxSettings = await storage.getIndexingSettings();

      const data = {
        exportedAt: new Date().toISOString(),
        version: 1,
        categories: allCategories.map(({ id, ...rest }) => rest),
        tools: toolsWithCategorySlug.map(({ id, categoryId, ...rest }) => rest),
        upvotes: allUpvotes.map((u) => {
          const tool = allTools.find((t) => t.id === u.toolId);
          return { toolSlug: tool?.slug || "", sessionId: u.sessionId };
        }),
        indexingSettings: {
          dailyLimit: idxSettings.dailyLimit,
          isEnabled: idxSettings.isEnabled,
        },
      };

      const date = new Date().toISOString().slice(0, 10);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="ai-discovery-hub-backup-${date}.zip"`);

      const archive = archiver("zip", { zlib: { level: 9 } });

      archive.on("error", (err) => {
        console.error("Archive error:", err);
        if (!res.headersSent) {
          res.status(500).json({ error: "Archive creation failed" });
        }
      });

      archive.pipe(res);

      archive.append(JSON.stringify(data, null, 2), { name: "data.json" });

      for (const tool of data.tools) {
        if (tool.screenshotUrl) {
          const filename = tool.screenshotUrl.split("/").pop();
          if (filename) {
            const img = await storage.getImageByFilename(filename);
            if (img) {
              archive.append(img.data, { name: `screenshots/${filename}` });
            }
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        res.on("finish", resolve);
        archive.on("error", reject);
        archive.finalize();
      });
    } catch (error) {
      console.error("Error exporting data:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to export data" });
      }
    }
  });

  app.post("/api/admin/export-selected", async (req, res) => {
    try {
      const { ids } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ error: "ids array is required" });
      }

      const allCategories = await storage.getCategories();
      const allToolsRaw = await storage.getAllToolsRaw();
      const selectedTools = allToolsRaw.filter((t) => ids.includes(t.id));

      if (selectedTools.length === 0) {
        return res.status(404).json({ error: "No tools found for given IDs" });
      }

      const categoryMap: Record<number, string> = {};
      for (const cat of allCategories) {
        categoryMap[cat.id] = cat.slug;
      }

      const toolsWithCategorySlug = selectedTools.map((t) => ({
        ...t,
        categorySlug: t.categoryId ? categoryMap[t.categoryId] || null : null,
      }));

      const data = {
        exportedAt: new Date().toISOString(),
        version: 1,
        categories: allCategories.map(({ id, ...rest }) => rest),
        tools: toolsWithCategorySlug.map(({ id, categoryId, ...rest }) => rest),
      };

      const date = new Date().toISOString().slice(0, 10);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", `attachment; filename="nixron-selected-${selectedTools.length}-tools-${date}.zip"`);

      const archive = archiver("zip", { zlib: { level: 9 } });
      archive.on("error", (err) => {
        console.error("Archive error:", err);
        if (!res.headersSent) {
          res.status(500).json({ error: "Archive creation failed" });
        }
      });
      archive.pipe(res);

      archive.append(JSON.stringify(data, null, 2), { name: "data.json" });

      for (const tool of selectedTools) {
        if (tool.screenshotUrl) {
          const filename = tool.screenshotUrl.split("/").pop();
          if (filename) {
            const img = await storage.getImageByFilename(filename);
            if (img) {
              archive.append(img.data, { name: `screenshots/${filename}` });
            }
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        res.on("finish", resolve);
        archive.on("error", reject);
        archive.finalize();
      });
    } catch (error) {
      console.error("Error exporting selected tools:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to export selected tools" });
      }
    }
  });

  app.post("/api/admin/import", uploadBackup.single("backup"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const zip = new AdmZip(req.file.buffer);
      const dataEntry = zip.getEntry("data.json");
      if (!dataEntry) {
        return res.status(400).json({ error: "Invalid backup: missing data.json" });
      }

      const data = JSON.parse(dataEntry.getData().toString("utf-8"));
      if (!data.categories || !data.tools) {
        return res.status(400).json({ error: "Invalid backup: missing categories or tools" });
      }

      const result = await db.transaction(async (tx) => {
        const upsertedCategories: any[] = [];
        for (const cat of data.categories) {
          const [upserted] = await tx
            .insert(categories)
            .values(cat)
            .onConflictDoUpdate({
              target: categories.slug,
              set: { name: cat.name, description: cat.description, icon: cat.icon },
            })
            .returning();
          upsertedCategories.push(upserted);
        }
        const categorySlugToId: Record<string, number> = {};
        for (const cat of upsertedCategories) {
          categorySlugToId[cat.slug] = cat.id;
        }

        const upsertedTools: any[] = [];
        for (const t of data.tools) {
          const { categorySlug, lastVerified, createdAt, ...rest } = t;
          if (rest.screenshotUrl && rest.screenshotUrl.startsWith("/images/")) {
            rest.screenshotUrl = rest.screenshotUrl.replace("/images/", "/screenshots/");
          }
          const toolData = {
            ...rest,
            categoryId: categorySlug ? categorySlugToId[categorySlug] || null : null,
            lastVerified: lastVerified ? new Date(lastVerified) : undefined,
            createdAt: createdAt ? new Date(createdAt) : undefined,
          };
          const { slug, status, specificCategories, categoryId, upvotes: incomingUpvotes, ...toolRest } = toolData;
          const [upserted] = await tx
            .insert(tools)
            .values(toolData)
            .onConflictDoUpdate({
              target: tools.slug,
              set: {
                ...toolRest,
                status: sql<string>`CASE WHEN ${tools.status} != 'draft' THEN ${tools.status} ELSE EXCLUDED.status END`,
                specificCategories: sql<string[]>`COALESCE(${tools.specificCategories}, EXCLUDED.specific_categories)`,
                categoryId: sql<number>`COALESCE(${tools.categoryId}, EXCLUDED.category_id)`,
                upvotes: sql<number>`GREATEST(${tools.upvotes}, EXCLUDED.upvotes)`,
              },
            })
            .returning();
          upsertedTools.push(upserted);
        }
        const toolSlugToId: Record<string, number> = {};
        for (const tool of upsertedTools) {
          toolSlugToId[tool.slug] = tool.id;
        }

        let screenshotCount = 0;
        for (const entry of zip.getEntries()) {
          if (entry.isDirectory) continue;
          if (entry.entryName.startsWith("images/") || entry.entryName.startsWith("screenshots/")) {
            const fileName = path.basename(entry.entryName);
            if (fileName) {
              const ext = fileName.split(".").pop()?.toLowerCase();
              const mimeType = ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "image/webp";
              await tx.insert(toolImages).values({ filename: fileName, data: entry.getData(), mimeType })
                .onConflictDoUpdate({ target: toolImages.filename, set: { data: entry.getData(), mimeType } });
              screenshotCount++;
            }
          }
        }

        let upvoteCount = 0;
        if (Array.isArray(data.upvotes) && data.upvotes.length > 0) {
          const upvoteItems: { toolId: number; sessionId: string }[] = [];
          for (const u of data.upvotes) {
            const toolId = toolSlugToId[u.toolSlug];
            if (toolId && u.sessionId) {
              upvoteItems.push({ toolId, sessionId: u.sessionId });
            }
          }
          const BATCH = 100;
          for (let i = 0; i < upvoteItems.length; i += BATCH) {
            const batch = upvoteItems.slice(i, i + BATCH);
            await tx.insert(upvotes).values(batch).onConflictDoNothing();
          }
          upvoteCount = upvoteItems.length;
        }

        if (data.indexingSettings) {
          const [existing] = await tx.select().from(indexingSettings).limit(1);
          if (existing) {
            await tx.update(indexingSettings).set({
              dailyLimit: data.indexingSettings.dailyLimit,
              isEnabled: data.indexingSettings.isEnabled,
            }).where(eq(indexingSettings.id, existing.id));
          } else {
            await tx.insert(indexingSettings).values({
              dailyLimit: data.indexingSettings.dailyLimit,
              isEnabled: data.indexingSettings.isEnabled,
            });
          }
        }

        return {
          categories: upsertedCategories.length,
          tools: upsertedTools.length,
          screenshots: screenshotCount,
          upvotes: upvoteCount,
        };
      });

      res.json({ success: true, imported: result });
    } catch (error) {
      console.error("Error importing data:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to import: " + (error instanceof Error ? error.message : "Unknown error") });
      }
    }
  });

  app.post("/api/admin/migrate-from-db", async (req, res) => {
    const { sourceUrl } = req.body;
    if (!sourceUrl || typeof sourceUrl !== "string") {
      return res.status(400).json({ error: "sourceUrl is required" });
    }
    const trimmed = sourceUrl.trim();
    if (!trimmed.startsWith("postgresql://") && !trimmed.startsWith("postgres://")) {
      return res.status(400).json({ error: "Invalid database URL. Must start with postgresql:// or postgres://" });
    }
    if (trimmed === process.env.DATABASE_URL) {
      return res.status(400).json({ error: "Cannot migrate from the same database" });
    }

    const sanitize = (msg: string) =>
      msg.replace(/postgresql:\/\/[^\s"']*/g, "[redacted]").replace(/postgres:\/\/[^\s"']*/g, "[redacted]");

    const sourcePool = new Pool({ connectionString: trimmed, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 10000 });
    let client: any;
    try {
      client = await sourcePool.connect();

      const [catRows, toolRows, imageRows, upvoteRows, settingsRows] = await Promise.all([
        client.query("SELECT * FROM categories ORDER BY id"),
        client.query("SELECT * FROM tools ORDER BY id"),
        client.query("SELECT filename, data, mime_type FROM tool_images ORDER BY id"),
        client.query("SELECT tool_id, session_id FROM upvotes ORDER BY id"),
        client.query("SELECT * FROM indexing_settings LIMIT 1"),
      ]);

      const result = await db.transaction(async (tx) => {
        let catCount = 0;
        for (const r of catRows.rows) {
          await tx.insert(categories).values({
            slug: r.slug, name: r.name, description: r.description,
            icon: r.icon, metaTitle: r.meta_title, metaDescription: r.meta_description,
            translations: r.translations,
          }).onConflictDoUpdate({
            target: categories.slug,
            set: { name: r.name, description: r.description, icon: r.icon,
              metaTitle: r.meta_title, metaDescription: r.meta_description },
          });
          catCount++;
        }

        const newCats = await tx.select({ id: categories.id, slug: categories.slug }).from(categories);
        const catSlugToId: Record<string, number> = {};
        for (const c of newCats) catSlugToId[c.slug] = c.id;
        const catIdMap: Record<number, number> = {};
        for (const r of catRows.rows) {
          const newId = catSlugToId[r.slug];
          if (newId) catIdMap[r.id] = newId;
        }

        let toolCount = 0;
        const toolIdMap: Record<number, number> = {};
        for (const r of toolRows.rows) {
          const newCategoryId = r.category_id ? (catIdMap[r.category_id] ?? null) : null;
          const [upserted] = await tx.insert(tools).values({
            name: r.name, slug: r.slug, tagline: r.tagline,
            description: r.description, websiteUrl: r.website_url,
            screenshotUrl: r.screenshot_url, screenshots: r.screenshots,
            logoUrl: r.logo_url, pricingType: r.pricing_type,
            pricingDetails: r.pricing_details, hasFreeTrialOption: r.has_free_trial,
            features: r.features, pros: r.pros, cons: r.cons,
            useCases: r.use_cases, specificCategories: r.specific_categories,
            faq: r.faq, lastVerified: r.last_verified,
            categoryId: newCategoryId, status: r.status,
            upvotes: r.upvotes ?? 0, isVerified: r.is_verified ?? false,
            isFeatured: r.is_featured ?? false, siteBlocked: r.site_blocked ?? false,
            suggestedCategory: r.suggested_category,
            scheduledPublishAt: r.scheduled_publish_at,
            createdAt: r.created_at, translations: r.translations,
          }).onConflictDoUpdate({
            target: tools.slug,
            set: {
              name: r.name, tagline: r.tagline, description: r.description,
              websiteUrl: r.website_url, screenshotUrl: r.screenshot_url,
              screenshots: r.screenshots, logoUrl: r.logo_url,
              pricingType: r.pricing_type, pricingDetails: r.pricing_details,
              hasFreeTrialOption: r.has_free_trial, features: r.features,
              pros: r.pros, cons: r.cons, useCases: r.use_cases,
              specificCategories: r.specific_categories, faq: r.faq,
              categoryId: newCategoryId,
              upvotes: sql<number>`GREATEST(${tools.upvotes}, EXCLUDED.upvotes)`,
              isVerified: r.is_verified ?? false, isFeatured: r.is_featured ?? false,
              translations: r.translations,
            },
          }).returning({ id: tools.id });
          if (upserted) toolIdMap[r.id] = upserted.id;
          toolCount++;
        }

        let imageCount = 0;
        for (const r of imageRows.rows) {
          await tx.insert(toolImages).values({ filename: r.filename, data: r.data, mimeType: r.mime_type })
            .onConflictDoUpdate({ target: toolImages.filename, set: { data: r.data, mimeType: r.mime_type } });
          imageCount++;
        }

        let upvoteCount = 0;
        const upvoteItems: { toolId: number; sessionId: string }[] = [];
        for (const r of upvoteRows.rows) {
          const newToolId = toolIdMap[r.tool_id];
          if (newToolId && r.session_id) upvoteItems.push({ toolId: newToolId, sessionId: r.session_id });
        }
        for (let i = 0; i < upvoteItems.length; i += 100) {
          await tx.insert(upvotes).values(upvoteItems.slice(i, i + 100)).onConflictDoNothing();
        }
        upvoteCount = upvoteItems.length;

        if (settingsRows.rows.length > 0) {
          const s = settingsRows.rows[0];
          const [existing] = await tx.select().from(indexingSettings).limit(1);
          if (existing) {
            await tx.update(indexingSettings)
              .set({ dailyLimit: s.daily_limit, isEnabled: s.is_enabled })
              .where(eq(indexingSettings.id, existing.id));
          } else {
            await tx.insert(indexingSettings).values({ dailyLimit: s.daily_limit, isEnabled: s.is_enabled });
          }
        }

        return { categories: catCount, tools: toolCount, images: imageCount, upvotes: upvoteCount };
      });

      res.json({ success: true, migrated: result });
    } catch (error) {
      const raw = error instanceof Error ? error.message : "Unknown error";
      console.error("Migration error:", sanitize(raw));
      res.status(500).json({ error: `Migration failed: ${sanitize(raw)}` });
    } finally {
      if (client) client.release();
      await sourcePool.end().catch(() => {});
    }
  });

  app.get("/api/admin/indexing/settings", async (_req, res) => {
    try {
      const settings = await storage.getIndexingSettings();
      const stats = await storage.getIndexingStats();
      const { isGoogleIndexingConfigured } = await import("./google-indexing");
      res.json({ settings, stats, configured: isGoogleIndexingConfigured() });
    } catch (error) {
      res.status(500).json({ error: "Failed to get indexing settings" });
    }
  });

  app.put("/api/admin/indexing/settings", async (req, res) => {
    try {
      const { dailyLimit, isEnabled } = req.body;
      const update: Record<string, unknown> = {};
      if (dailyLimit !== undefined) update.dailyLimit = Math.max(1, Math.min(200, parseInt(dailyLimit) || 10));
      if (isEnabled !== undefined) update.isEnabled = Boolean(isEnabled);
      const settings = await storage.updateIndexingSettings(update as any);
      res.json(settings);
    } catch (error) {
      res.status(500).json({ error: "Failed to update indexing settings" });
    }
  });

  app.get("/api/admin/indexing/queue", async (req, res) => {
    try {
      const status = req.query.status as string | undefined;
      const queue = await storage.getIndexingQueue(status);
      res.json(queue);
    } catch (error) {
      res.status(500).json({ error: "Failed to get indexing queue" });
    }
  });

  app.post("/api/admin/indexing/queue", async (req, res) => {
    try {
      const { toolIds, scheduledAt } = req.body;
      if (!Array.isArray(toolIds) || toolIds.length === 0) {
        return res.status(400).json({ error: "toolIds array is required" });
      }
      const schedDate = scheduledAt ? new Date(scheduledAt) : undefined;
      const siteUrl = "https://nixron.com";
      const items: { toolId: number; url: string; scheduledAt?: Date }[] = [];
      for (const id of toolIds) {
        const tool = await storage.getToolById(id);
        if (tool && tool.status !== "draft") {
          items.push({ toolId: id, url: `${siteUrl}/tool/${tool.slug}`, scheduledAt: schedDate });
        }
      }
      const created = await storage.bulkAddToIndexingQueue(items);
      res.json({ added: created.length });
    } catch (error) {
      res.status(500).json({ error: "Failed to add to indexing queue" });
    }
  });

  const INDEXING_LOCALES = ["es", "de", "fr", "pt-br"];
  function generateToolUrls(slug: string, siteUrl: string): string[] {
    return [
      `${siteUrl}/tool/${slug}`,
      ...INDEXING_LOCALES.map(loc => `${siteUrl}/${loc}/tools/${slug}`),
    ];
  }

  app.post("/api/admin/indexing/queue/add-all", async (req, res) => {
    try {
      const siteUrl = "https://nixron.com";
      const allTools = await storage.getTools(false);
      const existingQueue = await storage.getIndexingQueue();
      const existingUrls = new Set(existingQueue.map(q => q.url));
      const scheduledAt = req.body?.scheduledAt ? new Date(req.body.scheduledAt) : undefined;

      const newItems: { toolId: number; url: string; scheduledAt?: Date }[] = [];
      for (const t of allTools) {
        for (const url of generateToolUrls(t.slug, siteUrl)) {
          if (!existingUrls.has(url)) {
            newItems.push({ toolId: t.id, url, scheduledAt });
          }
        }
      }

      const created = await storage.bulkAddToIndexingQueue(newItems);
      const totalPossible = allTools.length * (1 + INDEXING_LOCALES.length);
      res.json({ added: created.length, skipped: totalPossible - created.length });
    } catch (error) {
      res.status(500).json({ error: "Failed to add all tools to queue" });
    }
  });

  app.delete("/api/admin/indexing/queue/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const deleted = await storage.removeFromIndexingQueue(id);
      res.json({ deleted });
    } catch (error) {
      res.status(500).json({ error: "Failed to remove from queue" });
    }
  });

  app.post("/api/admin/indexing/queue/:id/retry", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const item = await storage.updateIndexingQueueItem(id, { status: "pending", response: null as any, submittedAt: null as any });
      res.json(item);
    } catch (error) {
      res.status(500).json({ error: "Failed to retry queue item" });
    }
  });

  app.post("/api/admin/indexing/run-now", async (_req, res) => {
    try {
      const stats = await storage.getIndexingStats();
      let autoAdded = 0;
      if (stats.pending === 0) {
        const siteUrl = "https://nixron.com";
        const allTools = await storage.getTools(false);
        const existingQueue = await storage.getIndexingQueue();
        const existingUrls = new Set(existingQueue.map(q => q.url));
        const newItems: { toolId: number; url: string }[] = [];
        for (const t of allTools) {
          for (const url of generateToolUrls(t.slug, siteUrl)) {
            if (!existingUrls.has(url)) {
              newItems.push({ toolId: t.id, url });
            }
          }
        }
        if (newItems.length > 0) {
          const created = await storage.bulkAddToIndexingQueue(newItems);
          autoAdded = created.length;
          console.log(`[indexing] Auto-added ${autoAdded} URLs to queue before run`);
        }
      }
      const { runIndexingCycle } = await import("./indexing-scheduler");
      const result = await runIndexingCycle(true);
      res.json({ ...result, autoAdded });
    } catch (error) {
      console.error("[indexing] Run now error:", error);
      res.status(500).json({ error: "Failed to run indexing cycle" });
    }
  });

  setTimeout(async () => {
    try {
      const allTools = await storage.getTools(true);
      const untranslated = allTools.filter((t) => !t.translations);
      if (untranslated.length === 0) {
        console.log("Startup translation check: all tools already translated.");
        return;
      }
      console.log(`Startup translation: ${untranslated.length} untranslated tool(s) found. Translating...`);
      const { translateTool, SUPPORTED_LOCALES } = await import("./translator");
      let done = 0;
      for (const tool of untranslated) {
        try {
          const translations = await translateTool({
            name: tool.name,
            tagline: tool.tagline,
            description: tool.description,
            features: tool.features as string[] | null,
            pros: tool.pros as string[] | null,
            cons: tool.cons as string[] | null,
            useCases: tool.useCases as string[] | null,
            pricingDetails: tool.pricingDetails as string | null,
            faq: tool.faq as string | null,
            specificCategories: tool.specificCategories as string[] | null,
          }, [...SUPPORTED_LOCALES] as any);
          if (Object.keys(translations).length > 0) {
            await storage.updateToolTranslations(tool.id, translations);
          }
          done++;
          console.log(`Startup translation: ${done}/${untranslated.length} — ${tool.name}`);
        } catch (err) {
          console.error(`Startup translation failed for ${tool.name}:`, err);
        }
      }
      console.log(`Startup translation complete: ${done}/${untranslated.length} tools translated.`);
    } catch (err) {
      console.error("Startup translation check failed:", err);
    }
  }, 10000);

  return httpServer;
}
