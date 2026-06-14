"use client";

import { useState } from "react";

const PRESETS = [
  "A PNG logo with a transparent background, primarily blue, delivered as a public image URL.",
  "A landing page that mentions our product name and includes a working contact form.",
  "A 500+ word article about GenLayer with at least two external source links.",
];

export default function CreateJobForm({
  disabled,
  busy,
  onCreate,
}: {
  disabled: boolean;
  busy: boolean;
  onCreate: (criteria: string, freelancer: string, amount: string) => void;
}) {
  const [criteria, setCriteria] = useState("");
  const [freelancer, setFreelancer] = useState("");
  const [amount, setAmount] = useState("1");

  const freelancerValid = /^0x[0-9a-fA-F]{40}$/.test(freelancer.trim());
  const valid =
    criteria.trim().length > 0 && freelancerValid && Number(amount) > 0;
  const showAddrError = freelancer.trim().length > 0 && !freelancerValid;

  return (
    <section className="border border-rule bg-[var(--paper-raised)] p-6 shadow-sm">
      <header className="mb-4 border-b border-rule pb-3">
        <h2 className="font-display text-2xl font-medium text-balance text-ink">
          File a docket
        </h2>
        <p className="text-pretty mt-1 text-sm leading-relaxed text-ink-soft">
          Escrow funds against plain-English terms. The contract judges the
          deliverable against exactly what you write here.
        </p>
      </header>

      <div className="flex flex-col gap-2">
        <label htmlFor="criteria" className="ledger-label">
          Terms of acceptance
        </label>
        <textarea
          id="criteria"
          value={criteria}
          onChange={(e) => setCriteria(e.target.value)}
          rows={4}
          placeholder="Describe precisely what counts as acceptable work…"
          className="w-full resize-y border border-rule bg-paper p-3 text-sm leading-relaxed text-ink outline-none focus:border-[var(--accent)]"
        />
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setCriteria(p)}
              className="font-mono text-[0.7rem] uppercase tracking-wide text-ink-soft underline decoration-dotted underline-offset-4 transition-colors duration-150 ease-out hover:text-[var(--accent)]"
            >
              clause {i + 1}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
        <div className="flex flex-col gap-2">
          <label htmlFor="freelancer" className="ledger-label">
            Freelancer address
          </label>
          <input
            id="freelancer"
            value={freelancer}
            onChange={(e) => setFreelancer(e.target.value)}
            placeholder="0x…"
            aria-invalid={showAddrError}
            className="w-full border border-rule bg-paper px-3 py-2 font-mono text-sm text-ink outline-none focus:border-[var(--accent)]"
          />
          {showAddrError && (
            <p className="text-xs text-[var(--accent)]">
              Enter a valid 0x address (40 hex characters).
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="amount" className="ledger-label">
            Amount · GEN
          </label>
          <input
            id="amount"
            type="number"
            min="0"
            step="0.1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full border border-rule bg-paper px-3 py-2 font-mono text-sm tabular-nums text-ink outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      <button
        onClick={() => onCreate(criteria.trim(), freelancer.trim(), amount)}
        disabled={disabled || busy || !valid}
        className="mt-5 w-full bg-ink px-5 py-3 text-sm font-semibold text-paper transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-40"
      >
        {busy ? "Escrowing funds…" : "File & escrow funds"}
      </button>
      {disabled && (
        <p className="mt-2 text-xs text-[var(--seal-pending)]">
          Connect your wallet and set the contract address to file a docket.
        </p>
      )}
    </section>
  );
}
