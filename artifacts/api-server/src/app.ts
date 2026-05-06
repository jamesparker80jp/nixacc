import express, { type Express } from "express";
import cors from "cors";
import { createProxyMiddleware } from "http-proxy-middleware";

const app: Express = express();

app.use(cors());

const NIXRON_URL = "http://localhost:21923";

app.use(
  createProxyMiddleware({
    target: NIXRON_URL,
    changeOrigin: true,
    on: {
      error: (err, _req, res) => {
        console.error("[proxy] error:", err.message);
        if (!("headersSent" in res && res.headersSent)) {
          (res as express.Response).status(502).json({ error: "Upstream unavailable" });
        }
      },
    },
  })
);

export default app;
