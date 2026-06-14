"use client";

import { useState } from "react";
import { type Job, fromAtto } from "@/lib/escrow";

const SEAL: Record<Job["status"], { color: string; caption: string }> = {
  OPEN: { color: "var(--seal-open)", caption: "Filed · awaiting deliverable" },
  SUBMITTED: { color: "var(--seal-pending)", caption: "Submitted · awaiting verdict" },
  APPROVED: { color: "var(--seal-approved)", caption: "Approved · paid to freelancer" },
  REJECTED: { color: "var(--seal-rejected)", caption: "Rejected · refunded to client" },
};

function short(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

function sameAddr(a: string | null, b: string): boolean {
  return Boolean(a) && a!.toLowerCase() === b.toLowerCase();
}

export default function JobCard({
  job,
  account,
  busy,
  onSubmit,
  onEvaluate,
}: {
  job: Job;
  account: string | null;
  busy: string | null;
  onSubmit: (jobId: string, url: string) => void;
  onEvaluate: (jobId: string) => void;
}) {
  const [url, setUrl] = useState("");
  const seal = SEAL[job.status];

  const isFreelancer = sameAddr(account, job.freelancer);
  const isClient = sameAddr(account, job.client);
  const submitting = busy === `submit-${job.id}`;
  const evaluating = busy === `eval-${job.id}`;

  return (
    <article className="rise flex flex-col gap-4 border border-rule bg-[var(--paper-raised)] p-5 shadow-sm">
      {/* Docket header: number + amount, sealed status */}
      <header className="flex items-start justify-between gap-3 border-b border-rule pb-3">
        <div>
          <div className="ledger-label">Docket {job.id}</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-ink">
            {fromAtto(job.atto_amount)}
            <span className="ml-1 text-sm font-normal text-ink-soft">GEN escrowed</span>
          </div>
        </div>
        <span
          className="seal shrink-0 -rotate-3"
          style={{ color: seal.color }}
        >
          {job.status}
        </span>
      </header>

      <p className="font-mono text-[0.7rem] uppercase tracking-wide text-ink-faint">
        {seal.caption}
      </p>

      <div>
        <div className="ledger-label mb-1">Terms of acceptance</div>
        <p className="text-pretty border-l-2 border-[var(--rule-strong)] pl-3 text-[0.95rem] italic leading-relaxed text-ink">
          {job.criteria}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="ledger-label">Client</dt>
          <dd className="font-mono text-xs text-ink-soft">
            {short(job.client)}
            {isClient && <span className="ml-1 text-[var(--accent)]">(you)</span>}
          </dd>
        </div>
        <div>
          <dt className="ledger-label">Freelancer</dt>
          <dd className="font-mono text-xs text-ink-soft">
            {short(job.freelancer)}
            {isFreelancer && <span className="ml-1 text-[var(--accent)]">(you)</span>}
          </dd>
        </div>
      </dl>

      {job.deliverable_url && (
        <div>
          <div className="ledger-label mb-1">Exhibit · deliverable</div>
          <a
            href={job.deliverable_url}
            target="_blank"
            rel="noreferrer"
            className="docket-link break-all text-sm text-[var(--accent)]"
          >
            {job.deliverable_url}
          </a>
        </div>
      )}

      {job.verdict_reasoning && (
        <blockquote
          className="border-l-2 pl-3"
          style={{ borderColor: seal.color }}
        >
          <div className="ledger-label mb-1">Opinion of the contract</div>
          <p className="text-pretty text-sm leading-relaxed text-ink">
            {job.verdict_reasoning}
          </p>
        </blockquote>
      )}

      {/* Actions */}
      {job.status === "OPEN" && isFreelancer && (
        <div className="flex flex-col gap-2 border-t border-rule pt-4">
          <label htmlFor={`url-${job.id}`} className="ledger-label">
            Submit deliverable URL
          </label>
          <div className="flex gap-2">
            <input
              id={`url-${job.id}`}
              value={url}
              onChange={(ev) => setUrl(ev.target.value)}
              placeholder="https://…"
              className="min-w-0 flex-1 border border-rule bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-[var(--accent)]"
            />
            <button
              onClick={() => onSubmit(job.id, url)}
              disabled={submitting || !url.trim()}
              className="shrink-0 bg-ink px-4 py-2 text-sm font-semibold text-paper transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-40"
            >
              {submitting ? "Submitting…" : "Submit"}
            </button>
          </div>
        </div>
      )}

      {job.status === "OPEN" && !isFreelancer && (
        <p className="border-t border-rule pt-4 text-xs text-ink-faint">
          Awaiting the assigned freelancer&apos;s deliverable.
        </p>
      )}

      {job.status === "SUBMITTED" && (
        <div className="flex flex-col gap-2 border-t border-rule pt-4">
          <button
            onClick={() => onEvaluate(job.id)}
            disabled={evaluating}
            className="bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-paper transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-60"
          >
            {evaluating ? "Validators deliberating…" : "Render verdict"}
          </button>
          <p className="text-pretty text-xs leading-relaxed text-ink-faint">
            The contract fetches the deliverable and asks an LLM to judge it against
            the terms. Validators independently re-run the judgment; funds settle
            only when they agree.
          </p>
        </div>
      )}
    </article>
  );
}
