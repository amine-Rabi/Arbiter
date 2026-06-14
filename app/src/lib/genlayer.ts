/**
 * GenLayer client integration for the AI Escrow dApp.
 *
 * Reads talk directly to the GenLayer RPC (no wallet needed). Writes are signed
 * through the browser wallet (MetaMask) via a write client. The two-client
 * pattern follows the genlayer-js docs.
 */
import { createClient } from "genlayer-js";
import {
  localnet,
  studionet,
  testnetAsimov,
  testnetBradbury,
} from "genlayer-js/chains";
import type { GenLayerClient, GenLayerChain } from "genlayer-js/types";

export type NetworkName =
  | "localnet"
  | "studionet"
  | "testnetAsimov"
  | "testnetBradbury";

const CHAINS: Record<NetworkName, GenLayerChain> = {
  localnet,
  studionet,
  testnetAsimov,
  testnetBradbury,
};

/** Network + deployed contract address come from build-time env, overridable in the UI. */
export const DEFAULT_NETWORK: NetworkName =
  (process.env.NEXT_PUBLIC_GENLAYER_NETWORK as NetworkName) || "studionet";

export const DEFAULT_CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_ESCROW_ADDRESS || "";

export function getChain(network: NetworkName): GenLayerChain {
  return CHAINS[network] ?? studionet;
}

/** A read-only client — no wallet required. */
export function makeReadClient(network: NetworkName): GenLayerClient<GenLayerChain> {
  return createClient({ chain: getChain(network) });
}

/** A write client bound to the connected wallet account + injected provider. */
export function makeWriteClient(
  network: NetworkName,
  account: `0x${string}`,
): GenLayerClient<GenLayerChain> {
  const provider =
    typeof window !== "undefined"
      ? (window as unknown as { ethereum?: unknown }).ethereum
      : undefined;
  return createClient({
    chain: getChain(network),
    account,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ...(provider ? { provider: provider as any } : {}),
  });
}

/** Detect an injected EIP-1193 wallet. */
export function hasInjectedWallet(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean((window as unknown as { ethereum?: unknown }).ethereum)
  );
}

/** Request wallet accounts and return the first one (checksummed 0x address). */
export async function connectWallet(): Promise<`0x${string}`> {
  const eth = (window as unknown as {
    ethereum?: { request: (a: { method: string }) => Promise<string[]> };
  }).ethereum;
  if (!eth) throw new Error("No injected wallet found. Install MetaMask.");
  const accounts = await eth.request({ method: "eth_requestAccounts" });
  if (!accounts || accounts.length === 0) {
    throw new Error("Wallet returned no accounts.");
  }
  return accounts[0] as `0x${string}`;
}
