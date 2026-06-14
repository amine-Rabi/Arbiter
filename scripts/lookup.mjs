/**
 * Look up an already-submitted deploy transaction and print its contract address.
 *   node scripts/lookup.mjs 0xTXHASH
 */
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const imp = (p) => import(pathToFileURL(resolve(ROOT, p)).href);

const { config } = await imp("app/node_modules/dotenv/lib/main.js");
config({ path: resolve(ROOT, ".env") });

const { createClient, createAccount } = await imp(
  "app/node_modules/genlayer-js/dist/index.js",
);
const chains = await imp("app/node_modules/genlayer-js/dist/chains/index.js");

const NETWORK = process.env.GENLAYER_NETWORK || "studionet";
const hash = process.argv[2];
if (!hash) {
  console.error("Usage: node scripts/lookup.mjs 0xTXHASH");
  process.exit(1);
}

const account = createAccount(process.env.DEPLOYER_PRIVATE_KEY);
const client = createClient({ chain: chains[NETWORK], account });

const tx = await client.getTransaction({ hash });
console.log("Status:", tx?.statusName ?? tx?.status);

const addr =
  tx?.data?.contract_address ||
  tx?.contractAddress ||
  tx?.to ||
  tx?.recipient;

if (addr) {
  console.log("\nContract address:", addr);
  console.log("\nPut in app/.env.local:");
  console.log(`  NEXT_PUBLIC_GENLAYER_NETWORK=${NETWORK}`);
  console.log(`  NEXT_PUBLIC_ESCROW_ADDRESS=${addr}`);
} else {
  console.log("\nNo address field found. Full tx object keys:");
  console.log(Object.keys(tx || {}).join(", "));
  console.log("\nRaw tx:");
  console.log(JSON.stringify(tx, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2).slice(0, 3000));
}
