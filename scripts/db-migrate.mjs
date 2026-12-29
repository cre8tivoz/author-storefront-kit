import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { loadEnvFiles } from "./load-env.mjs";

loadEnvFiles();

const url =
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.POSTGRES_URL ??
  process.env.POSTGRES_PRISMA_URL;

if (!url) {
  console.error(
    "Missing Postgres URL. Set POSTGRES_URL_NON_POOLING (preferred for DDL) or POSTGRES_URL."
  );
  process.exit(1);
}

const sqlDir = fileURLToPath(new URL("../sql/", import.meta.url));
const files = readdirSync(sqlDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();

if (files.length === 0) {
  console.error("No .sql files found in sql/.");
  process.exit(1);
}

const sql = postgres(url, {
  max: 1,
  prepare: false
});

try {
  for (const file of files) {
    const body = readFileSync(join(sqlDir, file), "utf8");
    console.log(`Applying ${file}...`);
    await sql.unsafe(body);
    console.log(`Applied ${file}.`);
  }

  console.log("Database migration complete.");
} finally {
  await sql.end();
}
