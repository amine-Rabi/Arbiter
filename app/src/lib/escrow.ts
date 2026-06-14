/**
 * Typed wrappers around the FreelanceEscrow intelligent contract.
 *
 * Reads use readContract; writes use writeContract and wait for the receipt.
 * Money is handled in atto-scale (value * 10^18), matching the contract.
 */
import { TransactionStatus, ExecutionResult } from "genlayer-js/types";
import type {
  GenLayerClient,
  GenLayerChain,
  CalldataEncodable,
} from "genlayer-js/types";

export type JobStatus = "OPEN" | "SUBMITTED" | "APPROVED" | "REJECTED";

export interface Job {
  id: string;
  client: string;
  freelancer: string;
  criteria: string;
  atto_amount: string;
  status: JobStatus;
  deliverable_url: string;
  verdict_reasoning: string;
}

type Client = GenLayerClient<GenLayerChain>;

const TOKEN = 10n ** 18n;

/** Convert a human token amount ("1.5") to atto-scale bigint. */
export function toAtto(amount: string): bigint {
  const [whole, frac = ""] = amount.trim().split(".");
  const fracPadded = (frac + "0".repeat(18)).slice(0, 18);
  return BigInt(whole || "0") * TOKEN + BigInt(fracPadded || "0");
}

/** Convert atto-scale (string or bigint) to a trimmed human token string. */
export function fromAtto(atto: string | bigint): string {
  const v = typeof atto === "bigint" ? atto : BigInt(atto || "0");
  const whole = v / TOKEN;
  const frac = v % TOKEN;
  if (frac === 0n) return whole.toString();
  const fracStr = frac.toString().padStart(18, "0").replace(/0+$/, "");
  return `${whole}.${fracStr}`;
}

// --- Reads -----------------------------------------------------------------
export async function listJobs(client: Client, address: string): Promise<Job[]> {
  const result = (await client.readContract({
    address: address as `0x${string}`,
    functionName: "list_jobs",
    args: [],
  })) as unknown as Job[];
  return Array.isArray(result) ? result : [];
}

export async function getWithdrawable(
  client: Client,
  address: string,
  account: string,
): Promise<string> {
  const result = (await client.readContract({
    address: address as `0x${string}`,
    functionName: "get_withdrawable",
    args: [account],
  })) as unknown as string;
  return fromAtto(result ?? "0");
}

export async function getStats(
  client: Client,
  address: string,
): Promise<{ total_jobs: string; owner: string }> {
  return (await client.readContract({
    address: address as `0x${string}`,
    functionName: "get_stats",
    args: [],
  })) as unknown as { total_jobs: string; owner: string };
}

// --- Writes ----------------------------------------------------------------
async function writeAndWait(
  client: Client,
  address: string,
  functionName: string,
  args: CalldataEncodable[],
  value: bigint = 0n,
): Promise<void> {
  const txHash = await client.writeContract({
    address: address as `0x${string}`,
    functionName,
    args,
    value,
  });
  const receipt = await client.waitForTransactionReceipt({
    hash: txHash,
    status: TransactionStatus.ACCEPTED,
  });
  // A tx can finalize by consensus yet fail execution — surface that clearly.
  if (
    receipt?.txExecutionResultName &&
    receipt.txExecutionResultName === ExecutionResult.FINISHED_WITH_ERROR
  ) {
    throw new Error("Contract execution failed (see transaction trace).");
  }
}

export function createJob(
  client: Client,
  address: string,
  criteria: string,
  freelancer: string,
  attoAmount: bigint,
): Promise<void> {
  return writeAndWait(client, address, "create_job", [criteria, freelancer], attoAmount);
}

export function submitDeliverable(
  client: Client,
  address: string,
  jobId: string,
  url: string,
): Promise<void> {
  return writeAndWait(client, address, "submit_deliverable", [jobId, url]);
}

export function evaluateJob(
  client: Client,
  address: string,
  jobId: string,
): Promise<void> {
  return writeAndWait(client, address, "evaluate", [jobId]);
}

export function withdraw(client: Client, address: string): Promise<void> {
  return writeAndWait(client, address, "withdraw", []);
}
