# Arbiter — AI-Adjudicated Freelance Escrow on GenLayer

A trustless freelance escrow where the **accept/reject decision is made by an
intelligent contract**, not a human arbitrator. A client locks funds against
plain-English acceptance criteria; a freelancer submits a deliverable URL; the
contract fetches it, asks an LLM whether it meets the criteria, and settles the
escrow. The verdict runs under **Optimistic Democracy**: a leader proposes the
decision and validators independently re-run the same judgment, agreeing only
when the substantive accept/reject decision matches.

## Why this needs GenLayer

The core state transition — "does this deliverable satisfy these criteria?" — is
a subjective judgment over external web data. That cannot be done by a normal
smart contract or a single off-chain API call without reintroducing a trusted
party. GenLayer is what makes the verdict trustless and verifiable.

| Owner | Responsibility |
|---|---|
| **Frontend** | wallet UX, job listing, previews, status polling |
| **Contract** | escrowed funds, criteria, deliverable evidence, validator-verified verdict, settlement |
| **External source** | the deliverable page (validators re-fetch it; never trusted blindly) |

## Layout

```
contracts/escrow.py      the GenLayer intelligent contract (the heart)
tests/direct/            fast in-memory tests (lifecycle + consensus/validator)
pytest.ini               direct-mode test config
app/                     Next.js 16 + genlayer-js frontend (VoxAura dark theme)
  src/lib/genlayer.ts      client creation + wallet connection
  src/lib/escrow.ts        typed contract read/write wrappers (atto-scale money)
  src/lib/useEscrow.ts     React hook: wallet, network, jobs, actions
  src/components/          UI (create form, job cards, ambient background)
  src/app/page.tsx         the dApp page
```

## The contract

`FreelanceEscrow` lifecycle: `create_job` (payable, locks funds) →
`submit_deliverable` (freelancer posts a URL) → `evaluate` (the
consensus-critical AI verdict) → settlement credits the winner →
`withdraw` (pull-payment).

The equivalence principle in `evaluate` uses `gl.vm.run_nondet_unsafe`: the
validator **independently re-runs the full judgment** (re-fetch + re-prompt) and
agrees only when the boolean `approved` decision matches the leader. Reasoning
text may differ; the decision may not. A lying leader that proposes a
wrong-but-formatted verdict is rejected by honest validators.

Money is atto-scale (`value * 10^18`), the cross-chain standard.

## Develop & test the contract

```bash
pip install genvm-linter genlayer-test          # tooling
genvm-lint check contracts/escrow.py            # lint + validate (do this first)
python -m pytest tests/direct/                  # 14 fast in-memory tests
```

Direct mode runs the leader path and exercises validator agreement via the
`run_validator` cheatcode. For full consensus against real validators, deploy to
a network and run integration tests / the CLI.

## Deploy the contract

Two options.

### Option A — private key in `.env` (script)

A gitignored root `.env` holds the deployer key; `scripts/deploy.mjs` reads it
in your terminal and signs the deploy. The key is never bundled into the
frontend.

```bash
cp .env.example .env          # then edit .env:
#   DEPLOYER_PRIVATE_KEY=0x...   (0x + 64 hex chars)
#   GENLAYER_NETWORK=studionet
cd app && npm install         # ensures genlayer-js + dotenv are present
cd ..
node scripts/deploy.mjs
```

It prints the deployed contract address and the exact lines to paste into
`app/.env.local`.

> Security: keep the key in the root `.env` (gitignored). NEVER put a real key
> in `app/.env.local` or behind a `NEXT_PUBLIC_` variable — those are shipped to
> every visitor's browser.

### Option B — GenLayer CLI (encrypted keystore, no raw key in files)

```bash
genlayer network set studionet
genlayer account create --name dev1
genlayer account use dev1
genlayer deploy --contract contracts/escrow.py
```

Copy the deployed address.

## Run the frontend

```bash
cd app
npm install
cp .env.local.example .env.local      # set network + NEXT_PUBLIC_ESCROW_ADDRESS
npm run dev                           # http://localhost:3000
```

Then connect a wallet (MetaMask), pick the network, and either set the contract
address via `.env.local` or paste it at runtime with the **contract** button.

### Frontend scripts

```bash
npm run dev      # dev server
npm run build    # production build + typecheck
npm run lint
```

## Note on networks

Native value transfer on settlement uses `gl.get_contract_at(addr).emit_transfer(...)`.
Deploy to a network whose validators have an LLM provider configured so the
`evaluate` step can run. `studionet` is the easiest starting point.
