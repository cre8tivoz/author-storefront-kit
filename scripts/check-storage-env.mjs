import { loadEnvFiles } from "./load-env.mjs";

loadEnvFiles();

const required = [
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "POSTGRES_URL_NON_POOLING",
  "BLOB_READ_WRITE_TOKEN"
];

const optional = ["ADMIN_EMAILS", "RESEND_API_KEY", "ORDER_FROM_EMAIL"];

const missing = required.filter((name) => !process.env[name]);
const presentOptional = optional.filter((name) => Boolean(process.env[name]));

console.log("Storage env check");
console.log("=================");

for (const name of required) {
  console.log(`${missing.includes(name) ? "MISSING" : "OK     "} ${name}`);
}

for (const name of optional) {
  console.log(`${presentOptional.includes(name) ? "OK     " : "WARN   "} ${name} (optional for demo)`);
}

if (missing.length > 0) {
  process.exit(1);
}
