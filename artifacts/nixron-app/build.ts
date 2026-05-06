import path from "path";
import { fileURLToPath } from "url";
import { rm, cp } from "fs/promises";
import { build as esbuild } from "esbuild";
import { build as viteBuild } from "vite";
import { readFile } from "fs/promises";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NIXRON_DIR = path.resolve(__dirname, "../../nixron");
const OUT_DIR = path.resolve(__dirname, "dist");

const BUNDLE_ALLOWLIST = new Set([
  "@anthropic-ai/sdk",
  "@google/generative-ai",
  "adm-zip",
  "archiver",
  "axios",
  "compression",
  "connect-pg-simple",
  "cors",
  "date-fns",
  "drizzle-orm",
  "drizzle-zod",
  "express",
  "express-rate-limit",
  "express-session",
  "jsonwebtoken",
  "memorystore",
  "multer",
  "nanoid",
  "nodemailer",
  "openai",
  "p-limit",
  "p-retry",
  "passport",
  "passport-local",
  "pg",
  "stripe",
  "uuid",
  "ws",
  "xlsx",
  "zod",
  "zod-validation-error",
]);

const FORCE_EXTERNAL = [
  "pg-native",
  "playwright",
  "playwright-core",
  "@playwright/test",
  "chromium-bidi",
  "electron",
];

async function buildAll() {
  await rm(OUT_DIR, { recursive: true, force: true });

  console.log("building nixron client (frontend)...");

  const originalCwd = process.cwd();
  process.chdir(NIXRON_DIR);
  try {
    await viteBuild({
      configFile: path.resolve(NIXRON_DIR, "vite.config.ts"),
      logLevel: "info",
      css: {
        postcss: {
          plugins: [
            tailwindcss({
              config: path.resolve(NIXRON_DIR, "tailwind.config.ts"),
            }) as any,
            autoprefixer() as any,
          ],
        },
      },
    });
  } finally {
    process.chdir(originalCwd);
  }

  console.log("building nixron server (deployment bundle)...");

  const pkg = JSON.parse(
    await readFile(path.resolve(NIXRON_DIR, "package.json"), "utf-8"),
  );
  const allPkgDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const externals = [
    ...new Set([
      ...allPkgDeps.filter((dep) => !BUNDLE_ALLOWLIST.has(dep)),
      ...FORCE_EXTERNAL,
    ]),
  ];

  await esbuild({
    entryPoints: [path.resolve(NIXRON_DIR, "server/index.ts")],
    platform: "node",
    bundle: true,
    format: "cjs",
    outfile: path.resolve(OUT_DIR, "index.cjs"),
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    minify: true,
    external: externals,
    absWorkingDir: NIXRON_DIR,
    logLevel: "info",
    plugins: [
      {
        name: "exclude-vite-dev",
        setup(build) {
          build.onResolve({ filter: /\.\/vite$/ }, (args) => {
            if (args.importer.includes("server")) {
              return { path: args.path, namespace: "vite-dev-stub" };
            }
          });
          build.onLoad({ filter: /.*/, namespace: "vite-dev-stub" }, () => {
            return { contents: "module.exports = {};", loader: "js" };
          });
        },
      },
    ],
  });

  console.log("copying frontend assets...");
  await cp(
    path.resolve(NIXRON_DIR, "dist", "public"),
    path.resolve(OUT_DIR, "public"),
    { recursive: true },
  );

  console.log("build complete →", OUT_DIR);
}

buildAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
