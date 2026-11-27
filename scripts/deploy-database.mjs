import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import process from "node:process";

const require = createRequire(import.meta.url);

if (existsSync(".env")) process.loadEnvFile(".env");

if (!process.env.DATABASE_URL) {
  console.error("Database setup failed: DATABASE_URL must be set before starting the app.");
  process.exit(1);
}

// Keep the pooled runtime URL intact. Operators can supply a direct connection
// for Prisma Migrate without making DIRECT_URL mandatory in every environment.
const result = spawnSync(
  process.execPath,
  [require.resolve("prisma/build/index.js"), "migrate", "deploy"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: process.env.DIRECT_URL || process.env.DATABASE_URL,
    },
  },
);

if (result.error) {
  console.error("Database setup failed: could not launch Prisma Migrate.");
}
process.exitCode = result.status ?? 1;
