/**
 * PERMANENT CONTENT RULES — source of truth for all AI generation prompts.
 * Import these constants into ai-tool-generator.ts.
 * Edit this file to update rules globally. Never hardcode rules in prompt strings.
 */

export const DESCRIPTION_RULES = `
DESCRIPTION — ABSOLUTE RULES (check every word before finalizing):
1. Exactly 1 paragraph. Under 100 words.
2. ZERO pricing words allowed. This is a hard rule with zero exceptions:
   Never write: "free", "paid", "plan", "tier", "subscription", "per month",
   "per year", "enterprise", "pricing", "cost", "upgrade", "premium", "limited access",
   "business plan", "free version", "Pro plan", "trial", or any synonym.
   ALL pricing information belongs ONLY in the pricingDetails field.
3. Describe what the tool does, who uses it, and how. Facts only. No opinions.
4. Do not evaluate quality. Do not use "powerful", "best", "leading", "game-changing".
`;

export const HUMAN_TOUCH_RULES = `
HUMAN TOUCH — for the DESCRIPTION field only: keep it third-person and factual (a directory listing, not a review or first-person account), but make the prose feel written by a person, not a model. NEVER write the description in first person ("I", "we", "our"), and do not narrate personal experience ("in practice", "what you'll notice") inside the description — those are reserved for FAQ answers.
1. CONVERSATIONAL TONE (still third-person)
   - Use contractions naturally where they fit: "it's", "doesn't", "won't" — these read as human even in third-person prose
   - Second-person "you" is OK when describing what the user can do with the tool ("you can upload PDFs"); first-person is not
   - Vary sentence length: mix one short punchy sentence with one longer, more detailed one
   - Light asymmetry is fine — not every sentence needs to be the same shape
2. CONCRETE SPECIFICS (every description must include at least one)
   - Name actual integrations, file formats, models, languages, or workflows ("works with Slack and Notion", "exports to PDF and DOCX", "supports Python and TypeScript", "GPT-4o and Claude under the hood")
   - Prefer one real specific over three vague capabilities ("syncs with Google Calendar" beats "integrates with calendar apps")
3. AI-TELL PHRASES TO AVOID (in addition to existing forbidden list)
   - No "in today's fast-paced world", "in the digital age", "leverage", "robust", "seamless", "harness", "elevate", "unlock", "empower"
   - No "Whether you're X or Y" sentence openers
   - No tricolons ("X, Y, and Z" lists where every item is a vague abstraction like "speed, accuracy, and ease")
4. BEFORE / AFTER
   - BAD:  "Notion is a powerful all-in-one workspace that empowers users to seamlessly manage their notes, tasks, and projects."
   - GOOD: "Notion is a workspace that holds your notes, docs, and project boards in one place. It works on web, Mac, Windows, iOS, and Android, and connects to Slack, Google Drive, and GitHub."
   - BAD:  "Figma enables teams to collaboratively design beautiful interfaces in real-time."
   - GOOD: "Figma is a browser-based design tool. Multiple people can edit the same file at once, leave comments, and hand off specs to developers without exporting anything."
`;

export const PRICING_DETAILS_RULES = `
PRICING DETAILS — ABSOLUTE RULES:
1. FORBIDDEN phrases (never write these): "pricing not listed", "not listed",
   "price not listed", "pricing not confirmed", "not confirmed", "not disclosed",
   "pricing unavailable", "pricing shown on site", "check website", "visit site",
   "may vary", "available monthly". These phrases are ALWAYS wrong.
2. Every plan MUST have an actual price: "Plus: $20/mo." not "Plus: available monthly."
3. Monthly prices only. If only annual billing: "$X/year".
4. If you genuinely cannot find a price after research: write "custom pricing" or
   "contact sales" — NEVER "pricing not listed".
5. Format: One sentence per plan. "PlanName: $X/mo." per plan.
`;

export const FORBIDDEN_DESCRIPTION_PHRASES = [
  "plans range",
  "free tier",
  "paid plan",
  "subscription",
  "pricing",
  "per month",
  "per year",
  "/mo",
  "/yr",
  "enterprise option",
  "business plan",
  "free version",
  "premium",
  "upgrade",
  "limited access",
  "free plan",
  "trial",
];

export const FORBIDDEN_PRICING_PHRASES = [
  "pricing not listed",
  "not listed",
  "price not listed",
  "pricing not confirmed",
  "pricing unavailable",
  "not confirmed",
  "not disclosed",
  "pricing shown on site",
  "check website",
  "visit site for",
  "available monthly",
  "may vary",
  "may include",
];

export const PRICING_PATHS_TO_TRY = [
  "/pricing",
  "/plans",
  "/pricing-plans",
  "/plan",
  "/price",
  "/prices",
  "/pro",
  "/upgrade",
  "/subscribe",
  "/subscription",
  "/buy",
  "/checkout",
  "/billing",
  "/get-started",
  "/plans-pricing",
  "/pricing/individual",
  "/pricing/teams",
  "/pricing/pro",
  "/en/pricing",
  "/us/pricing",
  "/en-us/pricing",
  "/en/plans",
];

export const PRICE_CURRENCY_PATTERN = /[\$€£₹¥₩₦₨₪₫₲₵฿][\d,.]+|[\d,.]+\s*(?:USD|EUR|GBP|INR|JPY|KRW|AUD|CAD|SGD|CHF)\b/g;

export const PRICING_KEYWORDS_PATTERN = /\/mo(?:nth)?|\/yr(?:ear)?|per month|per year|per user|per seat|billed annually|free plan|free tier|pro plan|enterprise plan|save \d+%|most popular plan|pricing table|select a plan/i;
