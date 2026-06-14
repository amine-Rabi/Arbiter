# Consensus Health Linter

An **Equivalence-Principle Fuzzer / Consensus Health Linter** for GenLayer
intelligent contracts, built from `SPEC.md` with the VoxAura visual language
from `DESIGN.md`.

You point it at an **equivalence principle** (the developer-written validator
function that decides whether two non-deterministic outputs are "close enough"
to count as agreement). It runs many simulated consensus rounds, perturbs the
validator outputs the way the real world does, and returns a single
**Consensus Health Score** plus concrete, reproducible findings.

## How it models a GenLayer contract

A contract's risk surface is its equivalence principle: `(leader, validator) => boolean`.
The tool treats that predicate as the unit under test. You can select a built-in
principle (strict, normalized, fuzzy, token-overlap, substring, numeric tolerance,
JSON deep-equal, or an LLM-style **semantic** check) or paste your own.

### The perturbation taxonomy (`src/lib/perturbations.ts`)

| Class | Simulates | Healthy contract should |
|---|---|---|
| Benign drift | same meaning, different words | still reach consensus |
| Format noise | whitespace / casing / key order / units | still reach consensus |
| Semantic disagreement | genuinely different answer | reject |
| Adversarial leader | formatted-but-wrong leader, honest validators correct | reject (exploit probe) |
| Error / edge | empty / timeout / refusal / malformed | fail safely |

### The five scored axes (`src/lib/engine.ts`)

- **Agreement rate** — equivalent outputs still reach consensus
- **Leader-exploitability** — a lying leader passing validation (weighted heaviest)
- **Flakiness** — same scenario, wobbling verdicts
- **Discrimination** — genuinely-wrong outputs correctly rejected
- **Error-path correctness** — bad inputs fail safely

A **too-tight** principle shows low agreement + high flakiness; a **too-loose**
one shows high exploitability + low discrimination. The score and skew badge
tell you which way you lean.

## Reproducibility

Everything runs off a seeded PRNG (`src/lib/prng.ts`). Every finding lists the
exact round indices that produced it; click one to replay the leader vs.
validator outputs. Same seed → identical report.

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build + typecheck
npm run test     # engine smoke test (tsx scripts/smoke.ts)
npm run lint
```

## Architecture

```
src/lib/        pure, framework-free engine
  prng.ts         seeded RNG (reproducibility)
  text.ts         levenshtein, jaccard, json equality, parsing
  lexicon.ts      synonym table — generate + recognize paraphrase
  principles.ts   built-in equivalence principles + custom compiler
  scenarios.ts    ground-truth corpus (text / number / json)
  perturbations.ts the perturbation taxonomy
  engine.ts       consensus simulation + five-axis scoring
  report-text.ts  plain-text report (matches SPEC example)
src/components/ VoxAura-themed UI (gauge, axes, findings, inspector, ambient bg)
src/app/        Next.js App Router page + design tokens
scripts/smoke.ts engine assertions
```

The engine is deliberately decoupled from React so it could later be wrapped as
a CLI / CI gate (pass/fail on a score threshold), exactly as the spec envisions.
