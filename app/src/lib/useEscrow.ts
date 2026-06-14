"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_CONTRACT_ADDRESS,
  DEFAULT_NETWORK,
  type NetworkName,
  connectWallet,
  hasInjectedWallet,
  makeReadClient,
  makeWriteClient,
} from "./genlayer";
import {
  type Job,
  createJob as createJobTx,
  evaluateJob as evaluateJobTx,
  getWithdrawable,
  listJobs,
  submitDeliverable as submitDeliverableTx,
  toAtto,
  withdraw as withdrawTx,
} from "./escrow";

/**
 * Detect an injected wallet without a hydration mismatch. useSyncExternalStore
 * returns the server snapshot (false) during SSR and the client snapshot after
 * hydration, which is exactly the behavior we want — no setState-in-effect.
 */
const EMPTY_SUBSCRIBE = () => () => {};
function useWalletAvailable(): boolean {
  return useSyncExternalStore(
    EMPTY_SUBSCRIBE,
    () => hasInjectedWallet(), // client snapshot
    () => false, // server snapshot
  );
}

export interface EscrowState {
  network: NetworkName;
  setNetwork: (n: NetworkName) => void;
  contractAddress: string;
  setContractAddress: (a: string) => void;

  account: `0x${string}` | null;
  walletAvailable: boolean;
  connect: () => Promise<void>;

  jobs: Job[];
  withdrawable: string;
  loading: boolean;
  busy: string | null; // id of the in-flight action, for button spinners
  error: string | null;
  notice: string | null;

  refresh: () => Promise<void>;
  createJob: (criteria: string, freelancer: string, amount: string) => Promise<void>;
  submit: (jobId: string, url: string) => Promise<void>;
  evaluate: (jobId: string) => Promise<void>;
  withdraw: () => Promise<void>;
}

export function useEscrow(): EscrowState {
  const [network, setNetwork] = useState<NetworkName>(DEFAULT_NETWORK);
  const [contractAddress, setContractAddress] = useState<string>(DEFAULT_CONTRACT_ADDRESS);
  const [account, setAccount] = useState<`0x${string}` | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [withdrawable, setWithdrawable] = useState<string>("0");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const walletAvailable = useWalletAvailable();
  const readClient = useMemo(() => makeReadClient(network), [network]);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const addr = await connectWallet();
      setAccount(addr);
      setNotice("Wallet connected.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!contractAddress) {
      setJobs([]);
      setWithdrawable("0");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await listJobs(readClient, contractAddress);
      setJobs(list);
      if (account) {
        setWithdrawable(await getWithdrawable(readClient, contractAddress, account));
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? `Failed to read contract: ${e.message}`
          : String(e),
      );
    } finally {
      setLoading(false);
    }
  }, [readClient, contractAddress, account]);

  useEffect(() => {
    // Defer to a macrotask so we don't call setState synchronously inside the
    // effect body (avoids cascading-render warning and double initial fetch).
    const t = setTimeout(() => {
      void refresh();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh]);

  // --- Write actions, each guarded and followed by a refresh ---------------
  const runWrite = useCallback(
    async (id: string, fn: (writeClient: ReturnType<typeof makeWriteClient>) => Promise<void>, okMsg: string) => {
      setError(null);
      setNotice(null);
      if (!account) {
        setError("Connect your wallet first.");
        return;
      }
      if (!contractAddress) {
        setError("Set the deployed contract address first.");
        return;
      }
      setBusy(id);
      try {
        const writeClient = makeWriteClient(network, account);
        // Ensure the wallet is on the right chain before writing.
        try {
          await writeClient.connect?.(network);
        } catch {
          /* connect is best-effort; writeContract will surface chain errors */
        }
        await fn(writeClient);
        setNotice(okMsg);
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(null);
      }
    },
    [account, contractAddress, network, refresh],
  );

  const createJob = useCallback(
    (criteria: string, freelancer: string, amount: string) =>
      runWrite(
        "create",
        (c) => createJobTx(c, contractAddress, criteria, freelancer, toAtto(amount)),
        "Job created and funds escrowed.",
      ),
    [runWrite, contractAddress],
  );

  const submit = useCallback(
    (jobId: string, url: string) =>
      runWrite(
        `submit-${jobId}`,
        (c) => submitDeliverableTx(c, contractAddress, jobId, url),
        "Deliverable submitted.",
      ),
    [runWrite, contractAddress],
  );

  const evaluate = useCallback(
    (jobId: string) =>
      runWrite(
        `eval-${jobId}`,
        (c) => evaluateJobTx(c, contractAddress, jobId),
        "AI adjudication complete — consensus reached.",
      ),
    [runWrite, contractAddress],
  );

  const withdraw = useCallback(
    () =>
      runWrite("withdraw", (c) => withdrawTx(c, contractAddress), "Withdrawal complete."),
    [runWrite, contractAddress],
  );

  return {
    network,
    setNetwork,
    contractAddress,
    setContractAddress,
    account,
    walletAvailable,
    connect,
    jobs,
    withdrawable,
    loading,
    busy,
    error,
    notice,
    refresh,
    createJob,
    submit,
    evaluate,
    withdraw,
  };
}
