import express, { type Request, Response, NextFunction } from "express";
import compression from "compression";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { seedDatabase } from "./seed";

process.on("SIGHUP", () => {});

const originalExit = process.exit;
process.exit = function (code?: number) {
  const stack = new Error().stack || "";
  if (stack.includes("vite") && code === 1) {
    console.error("Vite error caught - recovering instead of exiting");
    return undefined as never;
  }
  return originalExit.call(process, code);
} as typeof process.exit;

const app = express();
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(compression({
  filter: (req, res) => {
    if (res.getHeader("Content-Type") === "text/event-stream") return false;
    return compression.filter(req, res);
  },
}));

app.use(
  express.json({
    limit: "10mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const path = req.path;
  if (path !== "/" && path.endsWith("/")) {
    const query = req.originalUrl.includes("?")
      ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
      : "";
    return res.redirect(301, path.slice(0, -1) + query);
  }
  next();
});

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

let appReady = false;

app.get("/", (req, res, next) => {
  if (appReady) return next();
  res.status(200).json({ status: "starting" });
});

app.get("/health", (_req, res) => {
  res.status(appReady ? 200 : 503).json({ status: appReady ? "ok" : "starting" });
});

async function checkAiIntegrations() {
  const openaiUrl = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const anthropicUrl = process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL;
  const openaiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  const anthropicKey = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY;

  const issues: string[] = [];

  if (!openaiUrl || !openaiKey) issues.push("OpenAI integration not set up (AI_INTEGRATIONS_OPENAI_* missing)");
  if (!anthropicUrl || !anthropicKey) issues.push("Anthropic integration not set up (AI_INTEGRATIONS_ANTHROPIC_* missing)");
  if (!process.env.DATABASE_URL) issues.push("DATABASE_URL is not set — enable PostgreSQL module in Replit");

  if (issues.length > 0) {
    console.error("\n╔══════════════════════════════════════════════════════════════╗");
    console.error("║          ⚠  SETUP REQUIRED — app may not work fully  ⚠       ║");
    console.error("╠══════════════════════════════════════════════════════════════╣");
    for (const issue of issues) {
      console.error(`║  • ${issue.slice(0, 57).padEnd(58)}║`);
    }
    console.error("╠══════════════════════════════════════════════════════════════╣");
    console.error("║  To fix: ask the Replit Agent:                               ║");
    console.error('║  "Run the Nixron setup — bash nixron/scripts/setup.sh and    ║');
    console.error('║   provision the AI integrations"                             ║');
    console.error("╚══════════════════════════════════════════════════════════════╝\n");
  } else {
    console.log("[startup] All integrations OK");
  }
}

const port = parseInt(process.env.PORT || "3000", 10);

httpServer.listen(
  {
    port,
    host: "0.0.0.0",
    reusePort: true,
  },
  () => {
    log(`serving on port ${port}`);
    try {
      const { writeFileSync } = require("fs");
      writeFileSync("/tmp/.nixron-port", String(port), "utf8");
    } catch {
      /* non-critical */
    }

    (async () => {
      try {
        await checkAiIntegrations();
        await seedDatabase();
        await registerRoutes(httpServer, app);

        app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
          const status = err.status || err.statusCode || 500;
          const message = err.message || "Internal Server Error";

          console.error("Internal Server Error:", err);

          if (res.headersSent) {
            return next(err);
          }

          return res.status(status).json({ message });
        });

        if (process.env.NODE_ENV === "production") {
          serveStatic(app);
        } else {
          const { setupVite } = await import("./vite");
          await setupVite(httpServer, app);
        }

        appReady = true;
        log("App fully initialized and ready");

        const { storage } = await import("./storage");
        setInterval(async () => {
          try {
            const dueTools = await storage.getScheduledToolsDue();
            for (const tool of dueTools) {
              await storage.updateTool(tool.id, { status: "launched", scheduledPublishAt: null });
              log(`Auto-published scheduled tool: ${tool.name} (id=${tool.id})`);
            }
          } catch (err) {
            console.error("Scheduled publish check failed:", err);
          }
        }, 60_000);

        const { startIndexingScheduler } = await import("./indexing-scheduler");
        startIndexingScheduler();
      } catch (err) {
        console.error("Fatal startup error:", err);
        process.exit(1);
      }
    })();
  },
);
