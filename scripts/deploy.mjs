/**
 * Deploy the FreelanceEscrow contract using a private key from the root .env.
 *
 * This runs in your terminal (Node), never in the browser. The key stays in
 * the gitignored .env and is only used here to sign the deploy transaction.
 *
 * Usage (from project root):
 *   node scripts/deploy.mjs
 *
 * Requires the app/ dependencies (genlayer-js, dotenv) to be installed:
 *   cd app && npm install
 */
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const imp = (p) => import(pathToFileURL(resolve(ROOT, p)).href);

// Load .env from the project root.
const { config } = await imp("app/node_modules/dotenv/lib/main.js");
config({ path: resolve(ROOT, ".env") });

const { createClient, createAccount } = await imp(
  "app/node_modules/genlayer-js/dist/index.js",
);
const chains = await imp("app/node_modules/genlayer-js/dist/chains/index.js");
const { TransactionStatus, ExecutionResult } = await imp(
  "app/node_modules/genlayer-js/dist/types/index.js",
);

const PK = process.env.DEPLOYER_PRIVATE_KEY;
const NETWORK = process.env.GENLAYER_NETWORK || "studionet";

if (!PK || !/^0x[0-9a-fA-F]{64}$/.test(PK)) {
  console.error(
    "✗ DEPLOYER_PRIVATE_KEY missing or malformed in .env (need 0x + 64 hex chars).",
  );
  process.exit(1);
}

const chain = chains[NETWORK];
if (!chain) {
  console.error(`✗ Unknown network '${NETWORK}'. Use localnet | studionet | testnetAsimov | testnetBradbury.`);
  process.exit(1);
}

const account = createAccount(PK);
const client = createClient({ chain, account });

const code = readFileSync(resolve(ROOT, "contracts/escrow.py"), "utf-8");

console.log(`→ Deploying FreelanceEscrow to ${NETWORK} as ${account.address} …`);

const txHash = await client.deployContract({
  account,
  code,
  args: [],
});
console.log(`→ Deploy tx: ${txHash}`);

// Wait for ACCEPTED, not FINALIZED. On studionet finalization happens after an
// appeal window and can take minutes — ACCEPTED already confirms the deploy ran.
const receipt = await client.waitForTransactionReceipt({
  hash: txHash,
  status: TransactionStatus.ACCEPTED,
});

if (receipt?.txExecutionResultName === ExecutionResult.FINISHED_WITH_ERROR) {
  console.error("✗ Deploy transaction executed with an error. Inspect the receipt:");
  console.error(JSON.stringify(receipt, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2).slice(0, 2000));
  process.exit(1);
}

// The deployed address lives on the decoded transaction (a deploy's "recipient").
const tx = await client.getTransaction({ hash: txHash });
const address =
  tx?.data?.contract_address ||
  tx?.contractAddress ||
  tx?.recipient ||
  tx?.to ||
  receipt?.contractAddress;

console.log("\n✓ Deployed.");
if (address) {
  console.log(`\nContract address: ${address}`);
  console.log(`\nNext: put this in app/.env.local`);
  console.log(`  NEXT_PUBLIC_GENLAYER_NETWORK=${NETWORK}`);
  console.log(`  NEXT_PUBLIC_ESCROW_ADDRESS=${address}`);
} else {
  console.log(
    `Deployed (tx accepted), but couldn't read the address automatically.\n` +
      `Run:  node scripts/lookup.mjs ${txHash}`,
  );
}
