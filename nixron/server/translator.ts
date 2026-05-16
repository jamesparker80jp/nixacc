import Anthropic from "@anthropic-ai/sdk";
import { callWithRetry } from "./ai-retry";

function getAnthropic() {
  return new Anthropic({
    apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY || "placeholder",
    baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
  });
}

function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\s*```$/);
  return match ? match[1].trim() : trimmed;
}

export const SUPPORTED_LOCALES = ["es", "de", "fr", "pt-BR"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

const LOCALE_INSTRUCTIONS: Record<SupportedLocale, string> = {
  es: "Spanish (Latin American, neutral, informal but professional register — suitable for Spain and Latin America)",
  de: "German (clear, direct, modern — avoid overly formal or bureaucratic style)",
  fr: "French (standard, modern French — not overly formal, suitable for France and French-speaking countries)",
  "pt-BR": "Brazilian Portuguese (informal, warm register — NOT European Portuguese, use Brazilian vocabulary and style)",
};

export interface TranslationSet {
  tagline: string;
  description: string;
  features?: string[];
  pros?: string[];
  cons?: string[];
  useCases?: string[];
  pricingDetails?: string;
  faq?: string;
  specificCategories?: string[];
}

export interface CategoryTranslationSet {
  name: string;
  description: string;
  metaDescription: string;
  metaTitle: string;
}

export async function translateCategory(
  name: string,
  description: string,
  metaDescription: string,
  metaTitle: string,
  targetLocales: SupportedLocale[] = [...SUPPORTED_LOCALES]
): Promise<Record<string, CategoryTranslationSet>> {
  const results: Record<string, CategoryTranslationSet> = {};

  for (const locale of targetLocales) {
    const languageInstruction = LOCALE_INSTRUCTIONS[locale];
    try {
      const response = await callWithRetry(() => getAnthropic().messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 1024,
        temperature: 0.3,
        system: `You are a professional translator specializing in software and technology content. Translate the provided AI tools category metadata into ${languageInstruction}. Keep technical terms in English where they are universally known (e.g., "AI", "API"). Keep the same tone and length as the original. Return ONLY a JSON object with "name", "description", "metaDescription", and "metaTitle" keys.`,
        messages: [
          {
            role: "user",
            content: `Translate these texts for the AI tools category "${name}" into ${languageInstruction}:

NAME: ${name}

DESCRIPTION: ${description || ""}

META_DESCRIPTION: ${metaDescription || ""}

META_TITLE: ${metaTitle || ""}

Return JSON: { "name": "...", "description": "...", "metaDescription": "...", "metaTitle": "..." }`,
          },
        ],
      }), `category translation (${locale})`);

      const catTextBlock = response.content.find((b: { type: string }) => b.type === "text");
      const content = catTextBlock && catTextBlock.type === "text" ? (catTextBlock as { type: "text"; text: string }).text.trim() : null;
      if (content) {
        const parsed = JSON.parse(stripCodeFences(content));
        if (parsed.name) {
          results[locale] = {
            name: String(parsed.name),
            description: String(parsed.description || ""),
            metaDescription: String(parsed.metaDescription || ""),
            metaTitle: String(parsed.metaTitle || ""),
          };
        }
      }
    } catch (err) {
      console.error(`Category translation failed for locale ${locale}:`, err);
    }
  }

  return results;
}

export interface ToolTranslationInput {
  name: string;
  tagline: string;
  description: string;
  features?: string[] | null;
  pros?: string[] | null;
  cons?: string[] | null;
  useCases?: string[] | null;
  pricingDetails?: string | null;
  faq?: string | null;
  specificCategories?: string[] | null;
}

export async function translateFaqOnly(
  toolName: string,
  faqJson: string,
  targetLocales: SupportedLocale[] = [...SUPPORTED_LOCALES]
): Promise<Record<string, { faq: string }>> {
  const results: Record<string, { faq: string }> = {};

  let faqArray: unknown;
  try {
    faqArray = JSON.parse(faqJson);
  } catch {
    return results;
  }
  if (!Array.isArray(faqArray) || faqArray.length === 0) return results;

  for (const locale of targetLocales) {
    const languageInstruction = LOCALE_INSTRUCTIONS[locale];
    try {
      const systemPrompt = `Translate the provided FAQ array for an AI tool into ${languageInstruction}. Keep technical terms in English where everyone knows them (AI, API, brand names). Preserve any markdown formatting in the answers exactly (## headings, **bold**, numbered/bullet lists, line breaks). Preserve any "video" objects unchanged (do not translate URLs). Return ONLY a JSON array with the same length, each item shaped {"q":"...","a":"...","video":{...} or null}.

The original is written casually. The translation should sound like a native ${languageInstruction} speaker typed it. Keep the casual tone and simple words. Don't make it more formal.

NEVER use em dashes anywhere. Use commas, periods, or start a new sentence instead.`;

      const userPrompt = `Translate the FAQ for the tool "${toolName}" into ${languageInstruction}:\n\n${JSON.stringify(faqArray, null, 2)}\n\nReturn ONLY the JSON array, same length, same item shape.`;

      const response = await callWithRetry(() => getAnthropic().messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 4096,
        temperature: 0.3,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }), `faq-only translation (${locale})`);

      const respTextBlock = response.content.find((b: { type: string }) => b.type === "text");
      const content = respTextBlock && respTextBlock.type === "text" ? (respTextBlock as { type: "text"; text: string }).text.trim() : null;
      if (!content) continue;
      const parsed = JSON.parse(stripCodeFences(content));
      const sourceLen = (faqArray as unknown[]).length;
      if (!Array.isArray(parsed) || parsed.length !== sourceLen) {
        console.warn(`[faq-only translation] ${locale}: array length mismatch (got ${Array.isArray(parsed) ? parsed.length : "non-array"}, expected ${sourceLen}) — skipping locale`);
        continue;
      }
      const valid = parsed.every((item) =>
        item && typeof item === "object" &&
        typeof (item as any).q === "string" &&
        typeof (item as any).a === "string" &&
        ((item as any).video == null || (typeof (item as any).video === "object" && typeof (item as any).video.url === "string" && typeof (item as any).video.title === "string"))
      );
      if (!valid) {
        console.warn(`[faq-only translation] ${locale}: invalid item shape — skipping locale`);
        continue;
      }
      results[locale] = { faq: JSON.stringify(parsed) };
    } catch (err) {
      console.error(`FAQ-only translation failed for locale ${locale}:`, err);
    }
  }

  return results;
}

export async function translateTool(
  toolNameOrInput: string | ToolTranslationInput,
  tagline?: string,
  description?: string,
  targetLocales: SupportedLocale[] = [...SUPPORTED_LOCALES]
): Promise<Record<string, TranslationSet>> {
  const input: ToolTranslationInput = typeof toolNameOrInput === "string"
    ? { name: toolNameOrInput, tagline: tagline!, description: description! }
    : toolNameOrInput;

  if (typeof toolNameOrInput !== "string") {
    targetLocales = tagline as unknown as SupportedLocale[] || [...SUPPORTED_LOCALES];
  }

  const hasExtendedFields = !!(input.features?.length || input.pros?.length || input.cons?.length || input.useCases?.length || input.pricingDetails || input.faq || input.specificCategories?.length);
  const results: Record<string, TranslationSet> = {};

  for (const locale of targetLocales) {
    const languageInstruction = LOCALE_INSTRUCTIONS[locale];
    try {
      let systemPrompt: string;
      let userPrompt: string;

      if (hasExtendedFields) {
        const contentObj: Record<string, unknown> = {
          tagline: input.tagline,
          description: input.description,
        };
        if (input.features?.length) contentObj.features = input.features;
        if (input.pros?.length) contentObj.pros = input.pros;
        if (input.cons?.length) contentObj.cons = input.cons;
        if (input.useCases?.length) contentObj.useCases = input.useCases;
        if (input.specificCategories?.length) contentObj.specificCategories = input.specificCategories;
        if (input.pricingDetails) contentObj.pricingDetails = input.pricingDetails;
        if (input.faq) {
          try { contentObj.faq = JSON.parse(input.faq); } catch { contentObj.faq = input.faq; }
        }

        systemPrompt = `Translate the provided AI tool content into ${languageInstruction}. Keep technical terms in English where everyone knows them (AI, API, brand names). Return a JSON object with the same keys. Arrays stay arrays with the same number of items. The "faq" field must be an array of {"question":"...","answer":"..."} objects.

The original is written casually. The translation should sound like a native ${languageInstruction} speaker typed it, not like it was translated. Keep the same casual tone, opinions, and simple words. Use contractions where natural. Don't make it more formal than the original.

NEVER use em dashes anywhere. Use commas, periods, or start a new sentence instead.`;

        userPrompt = `Translate all content for the tool "${input.name}" into ${languageInstruction}:\n\n${JSON.stringify(contentObj, null, 2)}\n\nReturn JSON with the exact same keys. Keep arrays as arrays.`;
      } else {
        systemPrompt = `Translate the provided AI tool descriptions into ${languageInstruction}. Keep technical terms in English where everyone knows them (AI, API, brand names). Keep the same tone and length. Return ONLY a JSON object with "tagline" and "description" keys.

The original is written casually. The translation should sound like a native speaker typed it. Keep the casual tone and simple words. Don't make it more formal.

NEVER use em dashes anywhere. Use commas, periods, or start a new sentence instead.`;

        userPrompt = `Translate these texts for the tool "${input.name}" into ${languageInstruction}:\n\nTAGLINE: ${input.tagline}\n\nDESCRIPTION: ${input.description}\n\nReturn JSON: { "tagline": "...", "description": "..." }`;
      }

      const response = await callWithRetry(() => getAnthropic().messages.create({
        model: "claude-sonnet-4-6",
        max_tokens: 4096,
        temperature: 0.3,
        system: systemPrompt,
        messages: [
          { role: "user", content: userPrompt },
        ],
      }), `tool translation (${locale})`);

      const respTextBlock = response.content.find((b: { type: string }) => b.type === "text");
      const content = respTextBlock && respTextBlock.type === "text" ? (respTextBlock as { type: "text"; text: string }).text.trim() : null;
      if (content) {
        const parsed = JSON.parse(stripCodeFences(content));
        if (parsed.tagline && parsed.description) {
          const result: TranslationSet = {
            tagline: String(parsed.tagline),
            description: String(parsed.description),
          };
          if (Array.isArray(parsed.features) && parsed.features.length > 0) result.features = parsed.features.map(String);
          if (Array.isArray(parsed.pros) && parsed.pros.length > 0) result.pros = parsed.pros.map(String);
          if (Array.isArray(parsed.cons) && parsed.cons.length > 0) result.cons = parsed.cons.map(String);
          if (Array.isArray(parsed.useCases) && parsed.useCases.length > 0) result.useCases = parsed.useCases.map(String);
          if (Array.isArray(parsed.specificCategories) && parsed.specificCategories.length > 0) result.specificCategories = parsed.specificCategories.map(String);
          if (parsed.pricingDetails) result.pricingDetails = String(parsed.pricingDetails);
          if (parsed.faq) {
            result.faq = typeof parsed.faq === "string" ? parsed.faq : JSON.stringify(parsed.faq);
          }
          results[locale] = result;
        }
      }
    } catch (err) {
      console.error(`Translation failed for locale ${locale}:`, err);
    }
  }

  return results;
}
