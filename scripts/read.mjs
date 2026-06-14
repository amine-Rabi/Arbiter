/**
 * Read the live FreelanceEscrow contract state (no wallet needed).
 *   node scripts/read.mjs            (uses NEXT_PUBLIC_ESCROW_ADDRESS or arg)
 *   node scripts/read.mjs 0xADDRESS
 */
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const imp = (p) => import(pathToFileURL(resolve(ROOT, p)).href);

const { config } = await imp("app/node_modules/dotenv/lib/main.js");
config({ path: resolve(ROOT, ".env") });
config({ path: resolve(ROOT, "app/.env.local") });

const { createClient } = await imp("app/node_modules/genlayer-js/dist/index.js");
const chains = await imp("app/node_modules/genlayer-js/dist/chains/index.js");

const NETWORK = process.env.GENLAYER_NETWORK || process.env.NEXT_PUBLIC_GENLAYER_NETWORK || "studionet";
const address = process.argv[2] || process.env.NEXT_PUBLIC_ESCROW_ADDRESS;

if (!address) {
  console.error("No address. Pass one or set NEXT_PUBLIC_ESCROW_ADDRESS in app/.env.local.");
  process.exit(1);
}

const client = createClient({ chain: chains[NETWORK] });

console.log(`Reading ${address} on ${NETWORK} …\n`);

const stats = await client.readContract({ address, functionName: "get_stats", args: [] });
console.log("get_stats →", stats);

const jobs = await client.readContract({ address, functionName: "list_jobs", args: [] });
console.log("list_jobs →", Array.isArray(jobs) ? `${jobs.length} job(s)` : jobs);
console.log(JSON.stringify(jobs, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2));
