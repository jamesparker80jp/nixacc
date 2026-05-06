import { PRICING_PATHS_TO_TRY, PRICE_CURRENCY_PATTERN, PRICING_KEYWORDS_PATTERN } from "./content-rules";

type Browser = any;
type BrowserContext = any;
type Page = any;

export interface ScrapedData {
  title: string;
  metaDescription: string;
  headings: string[];
  bodyText: string;
  pricingText: string | null;
  pricingUrl: string | null;
  screenshotPath: string | null;
  screenshotBuffer: Buffer | null;
  links: string[];
}

const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15",
];

function getRandomUserAgent(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function randomDelay(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const BOT_CHECK_PATTERNS = [
  /checking your browser/i,
  /ray id/i,
  /cloudflare/i,
  /captcha/i,
  /verify you are human/i,
  /verification successful/i,
  /waiting for .+ to respond/i,
  /just a moment/i,
  /security check/i,
  /ddos protection/i,
  /please wait while we verify/i,
  /enable javascript and cookies/i,
  /access denied/i,
  /attention required/i,
  /performing security verification/i,
  /cf-browser-verification/i,
  /challenge-running/i,
  /hcaptcha/i,
  /bot detected/i,
];

function isBotCheckPage(bodyText: string, title: string): boolean {
  const combined = `${title} ${bodyText}`.toLowerCase();
  const hits = BOT_CHECK_PATTERNS.filter(p => p.test(combined)).length;
  return hits >= 2 || combined.length < 200;
}

function getProxyConfig(): { server: string; username: string; password: string } | null {
  const host = process.env.WEBSHARE_PROXY_HOST;
  const port = process.env.WEBSHARE_PROXY_PORT;
  const username = process.env.WEBSHARE_PROXY_USERNAME;
  const password = process.env.WEBSHARE_PROXY_PASSWORD;

  if (!host || !port || !username || !password) return null;

  return {
    server: `http://${host}:${port}`,
    username: `${username}-rotate`,
    password,
  };
}

async function launchBrowser(useProxy: boolean = false): Promise<Browser> {
  const args = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-accelerated-2d-canvas",
    "--disable-gpu",
    "--window-size=1920,1080",
    "--disable-blink-features=AutomationControlled",
    "--disable-features=IsolateOrigins,site-per-process",
    "--disable-site-isolation-trials",
    "--disable-web-security",
    "--disable-features=BlockInsecurePrivateNetworkRequests",
    "--ignore-certificate-errors",
  ];

  if (useProxy) {
    const proxy = getProxyConfig();
    if (proxy) {
      args.push(`--proxy-server=${proxy.server}`);
      console.log(`[scraper] Using rotating proxy: ${proxy.server}`);
    }
  }

  const { chromium } = await import("playwright");
  return chromium.launch({
    headless: true,
    args,
  });
}

async function createStealthContext(browser: Browser, useProxy: boolean = false): Promise<BrowserContext> {
  const userAgent = getRandomUserAgent();

  const contextOptions: any = {
    userAgent,
    viewport: { width: 1280, height: 800 },
    locale: "en-US",
    timezoneId: "America/New_York",
    colorScheme: "light" as const,
    deviceScaleFactor: 1,
    hasTouch: false,
    isMobile: false,
    javaScriptEnabled: true,
    bypassCSP: true,
    ignoreHTTPSErrors: true,
    extraHTTPHeaders: {
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Accept-Encoding": "gzip, deflate, br",
      "Cache-Control": "max-age=0",
      "Sec-Ch-Ua": '"Not_A Brand";v="8", "Chromium";v="120", "Google Chrome";v="120"',
      "Sec-Ch-Ua-Mobile": "?0",
      "Sec-Ch-Ua-Platform": '"Windows"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-User": "?1",
      "Upgrade-Insecure-Requests": "1",
    },
  };

  if (useProxy) {
    const proxy = getProxyConfig();
    if (proxy) {
      contextOptions.httpCredentials = { username: proxy.username, password: proxy.password };
    }
  }

  const context = await browser.newContext(contextOptions);

  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    Object.defineProperty(navigator, "plugins", { get: () => [1, 2, 3, 4, 5] });
    Object.defineProperty(navigator, "languages", { get: () => ["en-US", "en"] });

    (window as any).chrome = { runtime: {} };

    const originalQuery = window.navigator.permissions.query;
    window.navigator.permissions.query = (parameters: any) =>
      parameters.name === "notifications"
        ? Promise.resolve({ state: "denied" } as PermissionStatus)
        : originalQuery(parameters);

    const getParameter = WebGLRenderingContext.prototype.getParameter;
    WebGLRenderingContext.prototype.getParameter = function (parameter: number) {
      if (parameter === 37445) return "Intel Inc.";
      if (parameter === 37446) return "Intel Iris OpenGL Engine";
      return getParameter.call(this, parameter);
    };
  });

  return context;
}

async function safeGoto(page: Page, url: string): Promise<boolean> {
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25000 });
    try {
      await page.waitForLoadState("networkidle", { timeout: 6000 });
    } catch {}
    return true;
  } catch {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
      return true;
    } catch (e: any) {
      console.error("Navigation failed:", e?.message?.slice(0, 120));
      return false;
    }
  }
}

async function safeEval(page: Page, fn: () => any): Promise<any> {
  try {
    return await page.evaluate(fn);
  } catch (e: any) {
    if (e?.message?.includes("detached") || e?.message?.includes("closed") || e?.message?.includes("Target closed")) {
      console.error("Page closed during evaluate, skipping");
      return null;
    }
    throw e;
  }
}

async function safeScreenshot(page: Page): Promise<Buffer | null> {
  try {
    const buf = await page.screenshot({ type: "png", fullPage: false });
    return buf && Buffer.isBuffer(buf) && buf.length > 5000 ? buf : null;
  } catch (e: any) {
    console.error("Screenshot failed:", e?.message?.slice(0, 120));
    return null;
  }
}

async function simulateHumanBehavior(page: Page): Promise<void> {
  try {
    await page.mouse.move(randomDelay(100, 800), randomDelay(100, 400));
    await page.waitForTimeout(randomDelay(500, 1000));

    try {
      await page.waitForSelector("article, main, .content, [role='main'], body", {
        timeout: 3000,
        state: "attached",
      });
    } catch {}

    const scrollHeight = await page.evaluate(() => document.body.scrollHeight);
    const viewportHeight = 800;
    let scrollPosition = 0;

    while (scrollPosition < Math.min(scrollHeight, 2500)) {
      scrollPosition += viewportHeight / 2;
      await page.evaluate((pos) => window.scrollTo(0, pos), Math.min(scrollPosition, scrollHeight));
      await page.waitForTimeout(randomDelay(150, 300));
    }

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(randomDelay(300, 600));
  } catch {}
}

async function extractPageData(page: Page) {
  return safeEval(page, () => {
    const title = document.title || "";
    const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") || "";

    const headings: string[] = [];
    document.querySelectorAll("h1, h2, h3").forEach((h) => {
      const text = h.textContent?.trim();
      if (text && text.length < 200) headings.push(text);
    });

    const clonedBody = document.body.cloneNode(true) as HTMLElement;
    clonedBody.querySelectorAll("script, style, noscript, svg, iframe").forEach((s) => s.remove());
    let bodyText = clonedBody.innerText || "";
    bodyText = bodyText.replace(/\s+/g, " ").trim();
    if (bodyText.length > 8000) bodyText = bodyText.slice(0, 8000);

    const headerNavLinks: string[] = [];
    document.querySelectorAll("header a[href], nav a[href], [role='navigation'] a[href], [class*='nav'] a[href], [class*='header'] a[href], [class*='menu'] a[href]").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const text = a.textContent?.trim().toLowerCase() || "";
      if (text.length < 100 && href) headerNavLinks.push(`${text}|||${href}`);
    });

    const links: string[] = [];
    document.querySelectorAll("a[href]").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const text = a.textContent?.trim().toLowerCase() || "";
      if (text.length < 100) links.push(`${text}|||${href}`);
    });

    return { title, metaDescription: metaDesc, headings: headings.slice(0, 20), bodyText, headerNavLinks, links };
  });
}

async function scrapeOnce(domain: string, useProxy: boolean): Promise<ScrapedData & { _botBlocked: boolean }> {
  const cleanDomain = domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const url = `https://${cleanDomain}`;

  const browser = await launchBrowser(useProxy);

  const result: ScrapedData & { _botBlocked: boolean } = {
    title: cleanDomain,
    metaDescription: "",
    headings: [],
    bodyText: "",
    pricingText: null,
    pricingUrl: null,
    screenshotPath: null,
    screenshotBuffer: null,
    links: [],
    _botBlocked: false,
  };

  try {
    const context = await createStealthContext(browser, useProxy);
    const page = await context.newPage();

    await page.route("**/*", (route) => {
      const resourceType = route.request().resourceType();
      if (["media", "font"].includes(resourceType)) {
        route.abort().catch(() => {});
      } else {
        route.continue().catch(() => {});
      }
    });

    const loaded = await safeGoto(page, url);
    if (!loaded) {
      await browser.close().catch(() => {});
      return result;
    }

    await simulateHumanBehavior(page);

    const screenshotFilename = `${cleanDomain.replace(/[^a-z0-9]/gi, "-")}.webp`;

    const pageData = await extractPageData(page);

    if (pageData) {
      result.title = pageData.title || cleanDomain;
      result.metaDescription = pageData.metaDescription || "";
      result.headings = pageData.headings || [];
      result.bodyText = pageData.bodyText || "";

      if (isBotCheckPage(result.bodyText, result.title)) {
        result._botBlocked = true;
        console.log(`[scraper] Bot check detected on ${cleanDomain} (proxy: ${useProxy})`);
        await browser.close().catch(() => {});
        return result;
      }

      const pricingLinkPattern = /pricing|plans?|prices|subscribe|upgrade|buy|checkout|billing|cost\b/i;
      const domainHost = new URL(url).hostname;

      const resolvePricingLink = (linkStr: string): string | null => {
        const parts = linkStr.split("|||");
        const text = parts[0] || "";
        const href = parts.slice(1).join("|||") || "";
        if (pricingLinkPattern.test(text) || pricingLinkPattern.test(href)) {
          try {
            const resolvedUrl = new URL(href, url).href;
            const resolvedHost = new URL(resolvedUrl).hostname;
            if (resolvedUrl.startsWith("http") && (resolvedHost === domainHost || resolvedHost.endsWith(`.${domainHost}`) || domainHost.endsWith(`.${resolvedHost}`))) {
              return resolvedUrl;
            }
          } catch {}
        }
        return null;
      };

      const pricingCandidates = new Set<string>();

      for (const linkStr of (pageData.headerNavLinks || [])) {
        const resolved = resolvePricingLink(linkStr);
        if (resolved) {
          pricingCandidates.add(resolved);
          console.log(`[scraper] Pricing candidate from header/nav: ${resolved}`);
        }
      }

      for (const linkStr of (pageData.links || [])) {
        const parts = linkStr.split("|||");
        const href = parts.slice(1).join("|||") || "";
        result.links.push(href);

        const resolved = resolvePricingLink(linkStr);
        if (resolved) pricingCandidates.add(resolved);
      }

      const candidateArray = Array.from(pricingCandidates);
      if (candidateArray.length === 1) {
        result.pricingUrl = candidateArray[0];
        console.log(`[scraper] Single pricing link found: ${result.pricingUrl}`);
      } else if (candidateArray.length > 1) {
        const plansUrl = candidateArray.find(u => /\/plans\b/i.test(u));
        result.pricingUrl = plansUrl || candidateArray[0];
        console.log(`[scraper] Multiple pricing links found (${candidateArray.length}), selected: ${result.pricingUrl}`);
      }
    }

    const pngBuffer = await safeScreenshot(page);
    if (pngBuffer) {
      try {
        const sharpMod = (await import("sharp")).default;
        const webpBuffer = await sharpMod(pngBuffer)
          .resize(800, 500, { fit: "cover", position: "top" })
          .webp({ quality: 65 })
          .toBuffer();
        result.screenshotPath = `/screenshots/${screenshotFilename}`;
        result.screenshotBuffer = webpBuffer;
      } catch (err: any) {
        console.error("Sharp processing failed:", err?.message);
      }
    }

    if (!result.pricingUrl) {
      const domainParts = cleanDomain.split("/");
      const rootBase = `https://${domainParts[0]}`;
      const subpathBase = domainParts.length > 1 ? `https://${cleanDomain}` : null;

      const countPrices = (text: string): number => {
        const re = new RegExp(PRICE_CURRENCY_PATTERN.source, "g");
        return (text.match(re) || []).length;
      };
      const hasPricingKeywords = (text: string): boolean => PRICING_KEYWORDS_PATTERN.test(text);
      const isPricingPageTitle = (title: string, currentUrl: string): boolean => {
        const lower = title.toLowerCase();
        const urlLower = currentUrl.toLowerCase();
        return /pric|plan|billing|subscri/.test(lower) || /pric|plan|billing|subscri/.test(urlLower);
      };

      let bestCandidate: { url: string; priceCount: number } | null = null;

      const tryPricingUrl = async (candidateUrl: string): Promise<boolean> => {
        try {
          const testLoaded = await safeGoto(page, candidateUrl);
          if (!testLoaded) return false;
          const currentUrl = page.url();
          if (/404|not-found|error/.test(currentUrl)) return false;
          const testTitle = await safeEval(page, () => document.title || "");
          if (testTitle && /404|not found/i.test(testTitle)) return false;
          const testBody = await safeEval(page, () => {
            const el = document.body.cloneNode(true) as HTMLElement;
            el.querySelectorAll("script, style").forEach(s => s.remove());
            return (el.innerText || "").slice(0, 4000);
          });
          const priceCount = countPrices(testBody || "");
          const keywordMatch = hasPricingKeywords(testBody || "");
          const titleMatch = isPricingPageTitle(testTitle || "", currentUrl);
          if (priceCount >= 1 || (keywordMatch && titleMatch)) {
            console.log(`[scraper] Pricing candidate: ${candidateUrl} (${priceCount} prices, kw=${keywordMatch}, title=${titleMatch})`);
            if (!bestCandidate || priceCount > bestCandidate.priceCount) {
              bestCandidate = { url: candidateUrl, priceCount };
            }
            return priceCount >= 2;
          }
        } catch {}
        return false;
      };

      const basesToTry = subpathBase ? [subpathBase, rootBase] : [rootBase];
      let foundGood = false;
      for (const base of basesToTry) {
        for (const pricePath of PRICING_PATHS_TO_TRY) {
          const done = await tryPricingUrl(`${base}${pricePath}`);
          if (done) { foundGood = true; break; }
        }
        if (foundGood) break;
      }

      if (!bestCandidate) {
        const sitemapPricingUrl = await findPricingInSitemap(rootBase);
        if (sitemapPricingUrl) await tryPricingUrl(sitemapPricingUrl);
      }

      if (bestCandidate) {
        result.pricingUrl = bestCandidate.url;
        console.log(`[scraper] Selected pricing page: ${result.pricingUrl} (${bestCandidate.priceCount} price points)`);
      }
    }

    if (result.pricingUrl) {
      try {
        console.log(`[scraper] Scraping pricing page: ${result.pricingUrl}`);
        const pricingLoaded = await safeGoto(page, result.pricingUrl);
        if (pricingLoaded) {
          await page.waitForTimeout(3000);

          const consentSelectors = [
            'button:has-text("Get it")',
            'button:has-text("Accept")',
            'button:has-text("Got it")',
            'button:has-text("OK")',
            'button:has-text("Accept all")',
            'button:has-text("Accept cookies")',
            'button:has-text("I agree")',
            'button:has-text("Agree")',
            '[class*="cookie"] button',
            '[class*="consent"] button',
            '[id*="cookie"] button',
          ];
          for (const sel of consentSelectors) {
            try {
              const btn = await page.$(sel);
              if (btn && await btn.isVisible()) {
                await btn.click();
                console.log(`[scraper] Dismissed consent banner: ${sel}`);
                await page.waitForTimeout(1000);
                break;
              }
            } catch {}
          }

          await page.waitForTimeout(1000);

          const monthlySelectors = [
            '[data-interval="month"]',
            '[data-billing="monthly"]',
            '[data-period="monthly"]',
            '[role="tab"]:has-text("Monthly")',
            'button:has-text("Pay Monthly")',
            'button:has-text("Billed Monthly")',
            'button:has-text("Monthly")',
            'a:has-text("Monthly")',
            'label:has-text("Monthly")',
          ];
          let switchedToMonthly = false;
          for (const sel of monthlySelectors) {
            try {
              const candidates = await page.$$(sel);
              for (const btn of candidates) {
                if (await btn.isVisible()) {
                  const text = await btn.textContent().catch(() => "");
                  if (text && text.trim().length > 30) continue;
                  const tagName = await btn.evaluate(el => el.tagName.toLowerCase());
                  if (tagName === 'a') {
                    const href = await btn.getAttribute("href");
                    if (href && !href.startsWith("#") && !href.startsWith("javascript:")) continue;
                  }
                  await btn.click();
                  console.log(`[scraper] Clicked monthly pricing toggle: ${sel} ("${text?.trim().slice(0, 30)}")`);
                  await page.waitForTimeout(2000);
                  switchedToMonthly = true;
                  break;
                }
              }
              if (switchedToMonthly) break;
            } catch {}
          }
          if (!switchedToMonthly) {
            console.log("[scraper] No monthly pricing toggle found, using default pricing view");
          }

          const tableData = await safeEval(page, () => {
            const tables = document.querySelectorAll("table");
            if (tables.length === 0) return null;

            const results: string[] = [];
            tables.forEach((table) => {
              const rows = table.querySelectorAll("tr");
              if (rows.length < 2) return;

              const headers: string[] = [];
              const firstRow = rows[0];
              firstRow.querySelectorAll("th, td").forEach((cell) => {
                headers.push((cell as HTMLElement).innerText.replace(/\s+/g, " ").trim());
              });

              if (headers.length < 2) return;
              results.push("Plans: " + headers.filter(h => h).join(" | "));

              for (let i = 1; i < rows.length; i++) {
                const cells = rows[i].querySelectorAll("th, td");
                const rowLabel = (cells[0] as HTMLElement)?.innerText.replace(/\s+/g, " ").trim() || "";
                const values: string[] = [];
                for (let j = 1; j < cells.length; j++) {
                  const header = headers[j] || `Col${j}`;
                  const value = (cells[j] as HTMLElement)?.innerText.replace(/\s+/g, " ").trim() || "-";
                  values.push(`${header}: ${value}`);
                }
                if (rowLabel && values.length > 0) {
                  results.push(`${rowLabel} >> ${values.join(" | ")}`);
                }
              }
            });
            return results.length > 0 ? results.join("\n") : null;
          });

          let pricingData: string | null = null;

          if (tableData) {
            console.log(`[scraper] Found structured pricing table (${tableData.length} chars)`);
            pricingData = tableData;
          }

          const fullText = await safeEval(page, () => {
            const clonedBody = document.body.cloneNode(true) as HTMLElement;
            clonedBody.querySelectorAll("script, style, noscript, svg, iframe, table").forEach((s) => s.remove());
            let text = clonedBody.innerText || "";
            text = text.replace(/\s+/g, " ").trim();
            if (text.length > 4000) text = text.slice(0, 4000);
            return text;
          });

          if (fullText && fullText.length > 50) {
            pricingData = pricingData ? pricingData + "\n\n" + fullText : fullText;
          }

          if (pricingData && pricingData.length > 6000) {
            pricingData = pricingData.slice(0, 6000);
          }

          result.pricingText = pricingData || null;
          if (result.pricingText) {
            const re = new RegExp(PRICE_CURRENCY_PATTERN.source, "g");
            const priceMatches = result.pricingText.match(re);
            console.log(`[scraper] Extracted ${result.pricingText.length} chars of pricing text (${priceMatches?.length || 0} price points found)`);
            if (priceMatches?.length === 0) {
              const httpFallback = await fetchPricingFromUrl(result.pricingUrl!);
              if (httpFallback) {
                console.log(`[scraper] HTTP fallback fetched ${httpFallback.length} chars for ${result.pricingUrl}`);
                result.pricingText = result.pricingText + "\n\n" + httpFallback;
              }
            }
          }
        }
      } catch (err: any) {
        console.error("Pricing page scrape failed:", err?.message);
      }
    }

    await context.close().catch(() => {});
  } finally {
    await browser.close().catch(() => {});
  }

  return result;
}

async function findPricingInSitemap(rootBase: string): Promise<string | null> {
  try {
    const res = await fetch(`${rootBase}/sitemap.xml`, {
      headers: { "User-Agent": getRandomUserAgent() },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const xml = await res.text();
    const locMatches = xml.match(/<loc>([^<]+)<\/loc>/g) || [];
    const pricingUrl = locMatches
      .map(m => m.replace(/<\/?loc>/g, "").trim())
      .find(u => /pric|plan|billing|subscri/i.test(u));
    if (pricingUrl) console.log(`[scraper] Found pricing URL in sitemap: ${pricingUrl}`);
    return pricingUrl || null;
  } catch {
    return null;
  }
}

async function fetchFallbackScreenshot(domain: string): Promise<{ path: string; buffer: Buffer } | null> {
  const cleanDomain = domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const screenshotFilename = `${cleanDomain.replace(/[^a-z0-9]/gi, "-")}.webp`;

  const thumbUrl = `https://image.thum.io/get/width/1280/crop/800/https://${cleanDomain}`;
  console.log(`[scraper] Fetching fallback screenshot from thum.io for ${cleanDomain}...`);

  try {
    const response = await fetch(thumbUrl, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) {
      console.log(`[scraper] thum.io returned ${response.status} for ${cleanDomain}`);
      return null;
    }
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (buffer.length < 1000) {
      console.log(`[scraper] thum.io image too small (${buffer.length} bytes), skipping`);
      return null;
    }

    const sharpMod2 = (await import("sharp")).default;
    const webpBuffer = await sharpMod2(buffer)
      .resize(800, 500, { fit: "cover", position: "top" })
      .webp({ quality: 65 })
      .toBuffer();

    if (webpBuffer.length < 5000) {
      console.log(`[scraper] thum.io processed image too small (${webpBuffer.length} bytes), likely placeholder — skipping`);
      return null;
    }

    console.log(`[scraper] Fallback screenshot saved for ${cleanDomain}`);
    return { path: `/screenshots/${screenshotFilename}`, buffer: webpBuffer };
  } catch (err: any) {
    console.error(`[scraper] Fallback screenshot failed for ${cleanDomain}:`, err?.message?.slice(0, 120));
    return null;
  }
}

async function fetchPricingFromUrl(pricingUrl: string): Promise<string | null> {
  try {
    const res = await fetch(pricingUrl, {
      headers: { "User-Agent": getRandomUserAgent(), "Accept": "text/html" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000);
    const re = new RegExp(PRICE_CURRENCY_PATTERN.source, "g");
    const priceMatches = text.match(re);
    const hasPricingContent = (priceMatches && priceMatches.length > 0) || PRICING_KEYWORDS_PATTERN.test(text);
    if (hasPricingContent) {
      console.log(`[scraper] Fetched pricing text from ${pricingUrl} (${text.length} chars)`);
      return text;
    }
  } catch (err: any) {
    console.log(`[scraper] Failed to fetch pricing URL ${pricingUrl}: ${err?.message?.slice(0, 80)}`);
  }
  return null;
}

function findPricingLinksInHtml(html: string, baseUrl: string): string[] {
  const pricingPattern = /pricing|plans?|prices|subscribe|buy|billing|upgrade|cost\b/i;
  const candidates: string[] = [];

  const headerNavRegions = [
    /<header[^>]*>[\s\S]*?<\/header>/gi,
    /<nav[^>]*>[\s\S]*?<\/nav>/gi,
  ];

  let headerHtml = "";
  for (const regionPattern of headerNavRegions) {
    let match;
    while ((match = regionPattern.exec(html)) !== null) {
      headerHtml += " " + match[0];
    }
  }

  const linkPattern = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let linkMatch;
  const htmlToSearch = headerHtml || html;
  while ((linkMatch = linkPattern.exec(htmlToSearch)) !== null) {
    const href = linkMatch[1];
    const text = linkMatch[2].replace(/<[^>]+>/g, "").trim();
    if (pricingPattern.test(text) || pricingPattern.test(href)) {
      try {
        const resolvedUrl = new URL(href, baseUrl).href;
        if (resolvedUrl.startsWith("http")) {
          const resolvedHost = new URL(resolvedUrl).hostname;
          const baseHost = new URL(baseUrl).hostname;
          if (resolvedHost === baseHost || resolvedHost.endsWith(`.${baseHost}`) || baseHost.endsWith(`.${resolvedHost}`)) {
            candidates.push(resolvedUrl);
          }
        }
      } catch {}
    }
  }

  return [...new Set(candidates)];
}

async function fetchBasicPageData(domain: string): Promise<Partial<ScrapedData>> {
  const cleanDomain = domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const url = `https://${cleanDomain}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": getRandomUserAgent(), "Accept": "text/html" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return {};
    const html = await res.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
                      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
    const title = titleMatch ? titleMatch[1].trim() : cleanDomain;
    const metaDescription = descMatch ? descMatch[1].trim() : "";
    const headings: string[] = [];
    const headingPattern = /<h[1-3][^>]*>([^<]+)<\/h[1-3]>/gi;
    let m;
    while ((m = headingPattern.exec(html)) !== null && headings.length < 10) {
      headings.push(m[1].trim());
    }
    const bodyText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 3000);
    console.log(`[scraper] Basic fetch succeeded for ${cleanDomain} (title: ${title})`);

    let pricingUrl: string | null = null;
    let pricingText: string | null = null;

    const pricingLinks = findPricingLinksInHtml(html, url);
    if (pricingLinks.length > 0) {
      pricingUrl = pricingLinks[0];
      console.log(`[scraper] Found pricing link in HTML: ${pricingUrl}`);
      pricingText = await fetchPricingFromUrl(pricingUrl);
    }

    if (!pricingText) {
      const commonPaths = ["/pricing", "/plans", "/pricing-plans", "/plan", "/price"];
      const rootBase = `https://${cleanDomain.split("/")[0]}`;
      for (const pricePath of commonPaths) {
        const candidateUrl = `${rootBase}${pricePath}`;
        const text = await fetchPricingFromUrl(candidateUrl);
        if (text) {
          pricingUrl = candidateUrl;
          pricingText = text;
          console.log(`[scraper] Found pricing at common path: ${candidateUrl}`);
          break;
        }
      }
    }

    return { title, metaDescription, headings, bodyText, links: [], pricingText, pricingUrl };
  } catch (err: any) {
    console.log(`[scraper] Basic fetch failed for ${cleanDomain}: ${err?.message?.slice(0, 80)}`);
    return {};
  }
}

export async function scrapeWebsite(domain: string): Promise<ScrapedData> {
  const cleanDomain = domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
  const emptyResult: ScrapedData = {
    title: cleanDomain,
    metaDescription: "",
    headings: [],
    bodyText: "",
    pricingText: null,
    pricingUrl: null,
    screenshotPath: null,
    screenshotBuffer: null,
    links: [],
  };

  let playwrightAvailable = false;
  try {
    await import("playwright");
    playwrightAvailable = true;
  } catch {
    console.log(`[scraper] playwright not installed, using basic fetch + screenshot fallback`);
  }

  if (playwrightAvailable) {
    try {
      console.log(`[scraper] Attempting direct scrape of ${cleanDomain}...`);
      const directResult = await scrapeOnce(cleanDomain, false);

      if (!directResult._botBlocked) {
        console.log(`[scraper] Direct scrape succeeded for ${cleanDomain}`);
        const { _botBlocked, ...data } = directResult;
        if (!data.screenshotPath) {
          const fallback = await fetchFallbackScreenshot(cleanDomain);
          if (fallback) { data.screenshotPath = fallback.path; data.screenshotBuffer = fallback.buffer; }
        }
        return data;
      }

      const proxyConfig = getProxyConfig();
      if (!proxyConfig) {
        console.log(`[scraper] Bot blocked on ${cleanDomain}, no proxy configured. Skipping screenshot.`);
        const { _botBlocked, ...data } = directResult;
        return data;
      }

      console.log(`[scraper] Bot blocked on ${cleanDomain}, retrying with rotating proxy...`);
      const proxyResult = await scrapeOnce(cleanDomain, true);

      if (!proxyResult._botBlocked) {
        console.log(`[scraper] Proxy scrape succeeded for ${cleanDomain}`);
        const { _botBlocked, ...data } = proxyResult;
        if (!data.screenshotPath) {
          const fallback = await fetchFallbackScreenshot(cleanDomain);
          if (fallback) { data.screenshotPath = fallback.path; data.screenshotBuffer = fallback.buffer; }
        }
        return data;
      }

      console.log(`[scraper] Proxy also blocked for ${cleanDomain}. Skipping screenshot.`);
      const { _botBlocked, ...data } = proxyResult;
      return data;
    } catch (playwrightLaunchError: any) {
      const msg = playwrightLaunchError?.message?.slice(0, 120) || "unknown error";
      console.log(`[scraper] Playwright browser failed to launch (${msg}). Falling back to HTTP scraper.`);
    }
  }

  const basicData = await fetchBasicPageData(cleanDomain);
  const isBlocked = isBotCheckPage(basicData.bodyText || "", basicData.title || "");
  let screenshotPath: string | null = null;
  let screenshotBuffer: Buffer | null = null;
  if (!isBlocked) {
    const fallback = await fetchFallbackScreenshot(cleanDomain);
    if (fallback) { screenshotPath = fallback.path; screenshotBuffer = fallback.buffer; }
  }
  if (isBlocked) console.log(`[scraper] Basic fetch detected bot block on ${cleanDomain}, skipping screenshot.`);
  return { ...emptyResult, ...basicData, screenshotPath, screenshotBuffer };
}
