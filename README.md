# Genesis Agent #001

Autonomous economic agent — **V0.1**. The AI decides; the policy engine and smart
contracts enforce.

This version establishes the architecture, security model, wallet infrastructure,
trust model, agent loop, treasury accounting and dashboard. It runs on
**Base Sepolia only** and refuses to start against a mainnet configuration.

## What it does today

- Establishes an on-chain identity and trust relationship with a founder.
- Holds an operating wallet plus an optional treasury contract.
- Observes its treasury, runway, opportunities and tasks every cycle.
- Reasons through a provider-neutral `AgentLLM` (offline heuristic by default).
- Proposes actions that are checked by a deterministic policy engine before
  anything touches money.
- Executes approved testnet transfers, records revenue/expenses, and writes an
  auditable event ledger.
- Reports everything through a read-only dashboard with founder-gated controls.

It does **not** trade speculatively, spend without policy approval, run shell
commands or `eval`, read secrets from the reasoning layer, or create child agents.

## Architecture

```
apps/web        Next.js dashboard (overview, treasury, activity, opportunities,
                tasks, economics, trust, brain, audit) + founder-gated APIs
apps/agent      Long-running agent loop process
packages/shared     Types, lifecycle states, milestones, money, policy config
packages/database   Prisma schema, treasury accounting, event ledger
packages/blockchain Chains (testnet guard), balances, ABIs, explorer links
packages/wallet     Signer abstraction (read-only by default)
packages/policy     Deterministic policy engine (ALLOW / REQUIRE_APPROVAL / DENY)
packages/ai         AgentLLM: heuristic, OpenAI, Anthropic + fallback
packages/tools      Tool registry — the only way reasoning touches the system
packages/runtime    observe → analyze → plan → propose → policy → execute →
                    verify → record → learn
contracts           GenesisTrust, GenesisTreasury, GenesisPolicy (Foundry)
```

### Lifecycle states

| State | Treasury |
| --- | --- |
| `GENESIS` | $0 – $1k |
| `SURVIVAL` | $1k – $10k |
| `SUSTAINABILITY` | $10k – $100k |
| `GROWTH` | $100k – $1M |
| `SCALE` | $1M+ (child-agent *eligibility* only) |

## Security model

- The reasoning layer never sees secrets and can only act through registered
  tools; there is no shell, no `eval`, no schema access.
- Model output is validated with Zod before it reaches the policy engine.
- The policy engine is deterministic and independent of the model: transaction
  cap, daily cap, minimum reserve, approval threshold, allowed
  networks/assets/destinations, plus a pause switch.
- The outbound destination allowlist is **empty by default**, so no outbound
  transfer is possible until a founder configures one.
- The default signer is read-only; signing requires
  `AGENT_WALLET_SIGNER=local` with a server-side key.
- Dashboard mutations (pause, approvals, manual cycles) require
  `FOUNDER_API_TOKEN`. If it is unset, the dashboard is strictly read-only.
- Ledger payloads are redacted for key-like fields, and audit records store
  concise summaries rather than chain-of-thought.

Default policy: `maxTransaction $50`, `maxDailySpend $100`, `minimumReserve $100`,
`requireApprovalAbove $25`, networks `["base-sepolia"]`, assets `["ETH","USDC"]`.

## Local setup

Requires Node 20+, PostgreSQL 14+ and (for contracts) Foundry.

```bash
git clone https://github.com/noretake/Genesis-Agent-001.git
cd Genesis-Agent-001
npm install
cp .env.example .env      # then edit DATABASE_URL and, optionally, addresses
```

Create the database:

```bash
sudo -u postgres psql -c "create role genesis login password 'genesis'"
sudo -u postgres psql -c "create database genesis_agent owner genesis"
```

Initialise schema and seed the agent, founder, wallets, trust and policy:

```bash
npm run db:generate
npm run db:push
npm run db:seed
```

Run the dashboard and the agent:

```bash
npm run dev          # http://localhost:3000
npm run agent:once   # one observe→…→learn cycle
npm run agent        # continuous loop (AGENT_INTERVAL_MS)
```

## Verification

```bash
npm test             # unit + integration (integration skips without DATABASE_URL)
npm run typecheck
npm run lint
npm run build
npm run test:contracts   # Foundry
```

Contracts pull `forge-std`, which is not vendored:

```bash
cd contracts && forge install foundry-rs/forge-std
```

## Deploying contracts (testnet)

Set `DEPLOYER_PRIVATE_KEY`, `FOUNDER_ADDRESS` and `AGENT_ADDRESS` in `.env`, then:

```bash
npm run deploy:contracts
```

Copy the deployed addresses into `NEXT_PUBLIC_TRUST_ADDRESS`,
`NEXT_PUBLIC_TREASURY_ADDRESS` and `NEXT_PUBLIC_POLICY_ADDRESS`.

## Roadmap beyond V0.1

- Real revenue integrations (bounty platforms, service delivery, invoicing).
- Price oracle instead of static approved prices.
- Multisig / session-key custody instead of a local dev signer.
- Child-agent creation and funding, gated by the founder and the trust contract.
