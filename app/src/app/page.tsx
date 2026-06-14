"use client";

import PaperBackdrop from "@/components/PaperBackdrop";
import CreateJobForm from "@/components/CreateJobForm";
import JobCard from "@/components/JobCard";
import { useEscrow } from "@/lib/useEscrow";

function short(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export default function Home() {
  const e = useEscrow();
  const canAct = Boolean(e.account && e.contractAddress);

  return (
    <div className="relative min-h-dvh">
      <PaperBackdrop />

      <div
        className="relative mx-auto max-w-5xl px-5 sm:px-8"
        style={{ zIndex: "var(--z-raised)" }}
      >
        {/* Masthead */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pt-8 pb-4">
          <div>
            <h1 className="font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
              Arbiter
            </h1>
            <p className="ledger-label mt-1">The Freelance Escrow Docket · GenLayer</p>
          </div>

          <div className="flex items-center gap-2">
            <span className="border border-rule px-3 py-2 font-mono text-xs uppercase tracking-wide text-ink-soft">
              {e.network}
            </span>
            {e.account ? (
              <span className="border border-ink px-3 py-2 font-mono text-xs tabular-nums text-ink">
                {short(e.account)}
              </span>
            ) : (
              <button
                onClick={() => void e.connect()}
                disabled={!e.walletAvailable}
                className="bg-ink px-4 py-2 text-sm font-semibold text-paper transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-40"
              >
                {e.walletAvailable ? "Connect wallet" : "No wallet"}
              </button>
            )}
          </div>
        </header>

        {/* Hero / preamble */}
        <section className="grid grid-cols-1 gap-6 border-b border-rule py-10 md:grid-cols-[1.5fr_1fr]">
          <div>
            <p className="ledger-label">In the matter of trustless settlement</p>
            <h2 className="font-display text-pretty mt-3 text-3xl font-medium leading-[1.1] text-ink sm:text-4xl">
              Lock the funds. File the terms.
              <span className="text-[var(--accent)]"> The contract renders the verdict.</span>
            </h2>
          </div>
          <p className="text-pretty self-end text-[0.95rem] leading-relaxed text-ink-soft">
            A client escrows funds against plain-English terms. A GenLayer
            intelligent contract fetches the freelancer&apos;s deliverable, judges it
            with an LLM, and settles — releasing payment or refunding — with no
            human arbitrator. Every verdict is re-checked by validators under
            Optimistic Democracy.
          </p>
        </section>

        {/* Alerts */}
        <div aria-live="polite" className="mt-6 flex flex-col gap-3">
          {e.error && (
            <div className="border-l-4 border-[var(--accent)] bg-[var(--paper-raised)] px-4 py-3 text-sm text-ink">
              <span className="font-semibold text-[var(--accent)]">Objection. </span>
              {e.error}
            </div>
          )}
          {e.notice && (
            <div className="border-l-4 border-[var(--seal-open)] bg-[var(--paper-raised)] px-4 py-3 text-sm text-ink">
              {e.notice}
            </div>
          )}
          {!e.contractAddress && (
            <div className="border-l-4 border-[var(--seal-pending)] bg-[var(--paper-raised)] px-4 py-3 text-sm text-ink">
              No contract on record. Deploy{" "}
              <code className="font-mono text-[var(--accent)]">contracts/escrow.py</code>,
              then open <span className="font-semibold">registry</span> above and enter its address.
            </div>
          )}
        </div>

        {/* Main grid */}
        <main className="grid grid-cols-1 gap-6 py-8 lg:grid-cols-[380px_1fr]">
          <aside className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
            <CreateJobForm
              disabled={!canAct}
              busy={e.busy === "create"}
              onCreate={e.createJob}
            />

            {/* Ledger balance */}
            <div className="border border-rule bg-[var(--paper-raised)] p-5 shadow-sm">
              <div className="ledger-label">Funds owed to you</div>
              <div className="mt-1 flex items-end justify-between gap-3">
                <div className="font-mono text-2xl font-semibold tabular-nums text-ink">
                  {e.withdrawable}
                  <span className="ml-1 text-sm font-normal text-ink-soft">GEN</span>
                </div>
                <button
                  onClick={() => void e.withdraw()}
                  disabled={!canAct || e.busy === "withdraw" || e.withdrawable === "0"}
                  className="border border-ink px-4 py-2 text-sm font-semibold text-ink transition-colors duration-150 ease-out hover:bg-ink hover:text-paper disabled:border-rule disabled:text-ink-faint disabled:hover:bg-transparent"
                >
                  {e.busy === "withdraw" ? "Collecting…" : "Collect"}
                </button>
              </div>
            </div>
          </aside>

          <section className="min-w-0">
            <div className="mb-4 flex items-center justify-between border-b border-rule pb-2">
              <h3 className="font-display text-xl font-medium text-ink">
                The docket
                {e.jobs.length > 0 && (
                  <span className="ml-2 font-mono text-sm tabular-nums text-ink-faint">
                    {e.jobs.length}
                  </span>
                )}
              </h3>
              <button
                onClick={() => void e.refresh()}
                disabled={e.loading || !e.contractAddress}
                className="font-mono text-xs uppercase tracking-wide text-ink-soft underline decoration-dotted underline-offset-4 transition-colors duration-150 ease-out hover:text-[var(--accent)] disabled:text-ink-faint"
              >
                {e.loading ? "reading…" : "refresh"}
              </button>
            </div>

            {e.jobs.length === 0 ? (
              <div className="flex min-h-72 flex-col items-center justify-center gap-3 border border-dashed border-[var(--rule-strong)] p-10 text-center">
                <span className="font-display text-2xl text-ink-faint">No entries on the docket</span>
                <p className="text-pretty max-w-sm text-sm text-ink-soft">
                  {e.contractAddress
                    ? "File the first docket from the panel on the left to escrow funds."
                    : "Enter a deployed contract address in the registry to load the docket."}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                {e.jobs.map((job) => (
                  <JobCard
                    key={job.id}
                    job={job}
                    account={e.account}
                    busy={e.busy}
                    onSubmit={e.submit}
                    onEvaluate={e.evaluate}
                  />
                ))}
              </div>
            )}
          </section>
        </main>

        <footer className="border-t-2 border-ink py-6">
          <p className="text-pretty font-mono text-[0.7rem] uppercase tracking-wide text-ink-faint">
            Arbiter · verdicts rendered by an intelligent contract, verified by
            validators under Optimistic Democracy.
          </p>
        </footer>
      </div>
    </div>
  );
}
