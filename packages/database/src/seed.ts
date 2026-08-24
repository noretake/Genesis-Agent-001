/**
 * Bootstraps Genesis Agent #001: identity, wallets, trust, policy, milestone
 * and tool registry. Idempotent — safe to re-run.
 *
 * Economic history is NOT fabricated here: the treasury starts empty and only
 * grows from real recorded revenue/deposits. Pass --demo to insert clearly
 * labelled development-only sample records.
 */
import {
  AGENT_MISSION,
  AGENT_NAME,
  AGENT_SLUG,
  LedgerEventType,
  loadRuntimeConfig,
} from "@genesis/shared";
import { prisma } from "./client.js";
import { publishPolicy } from "./agent.js";
import { recordEvent } from "./ledger.js";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

async function main() {
  const demo = process.argv.includes("--demo");
  const config = loadRuntimeConfig();
  const founderAddress = (process.env.FOUNDER_WALLET_ADDRESS ?? ZERO_ADDRESS).toLowerCase();
  const agentAddress = (process.env.AGENT_ADDRESS ?? ZERO_ADDRESS).toLowerCase();
  const treasuryAddress = (process.env.NEXT_PUBLIC_TREASURY_ADDRESS ?? "").toLowerCase();

  const founder = await prisma.founder.upsert({
    where: { walletAddress: founderAddress },
    update: {},
    create: { label: "Founder", walletAddress: founderAddress },
  });

  const existing = await prisma.agent.findUnique({ where: { slug: AGENT_SLUG } });
  const agent = await prisma.agent.upsert({
    where: { slug: AGENT_SLUG },
    update: { network: config.network, founderId: founder.id },
    create: {
      slug: AGENT_SLUG,
      name: AGENT_NAME,
      mission: AGENT_MISSION,
      network: config.network,
      founderId: founder.id,
    },
  });

  if (!existing) {
    await recordEvent({
      agentId: agent.id,
      type: LedgerEventType.AGENT_CREATED,
      summary: `${AGENT_NAME} initialised on ${config.network}`,
      payload: { network: config.network, chainId: config.chainId },
    });
  }

  const wallets = [
    { kind: "AGENT_OPERATING" as const, address: agentAddress, label: "Agent operating wallet", contract: false },
    { kind: "FOUNDER" as const, address: founderAddress, label: "Founder wallet", contract: false },
    ...(treasuryAddress
      ? [
          {
            kind: "MASTER_TREASURY" as const,
            address: treasuryAddress,
            label: "Master treasury (contract-controlled)",
            contract: true,
          },
        ]
      : []),
  ];

  for (const wallet of wallets) {
    await prisma.wallet.upsert({
      where: { agentId_kind_address: { agentId: agent.id, kind: wallet.kind, address: wallet.address } },
      update: { label: wallet.label, contract: wallet.contract },
      create: { ...wallet, agentId: agent.id, network: config.network },
    });
  }

  await prisma.trust.upsert({
    where: { agentId: agent.id },
    update: {
      trustAddress: process.env.NEXT_PUBLIC_TRUST_ADDRESS ?? null,
      treasuryAddress: process.env.NEXT_PUBLIC_TREASURY_ADDRESS ?? null,
      policyAddress: process.env.NEXT_PUBLIC_POLICY_ADDRESS ?? null,
      milestoneTargetUsd: config.milestoneTargetUsd,
    },
    create: {
      agentId: agent.id,
      founderId: founder.id,
      trustAddress: process.env.NEXT_PUBLIC_TRUST_ADDRESS ?? null,
      treasuryAddress: process.env.NEXT_PUBLIC_TREASURY_ADDRESS ?? null,
      policyAddress: process.env.NEXT_PUBLIC_POLICY_ADDRESS ?? null,
      milestoneTargetUsd: config.milestoneTargetUsd,
    },
  });

  const activePolicy = await prisma.policy.findFirst({ where: { agentId: agent.id, active: true } });
  if (!activePolicy) {
    await publishPolicy(agent.id, config.policy);
  }

  await prisma.milestone.upsert({
    where: { agentId_key: { agentId: agent.id, key: "MILESTONE_1M" } },
    update: { targetUsd: config.milestoneTargetUsd },
    create: { agentId: agent.id, key: "MILESTONE_1M", targetUsd: config.milestoneTargetUsd },
  });

  const tools = [
    { name: "wallet_balance", description: "Read on-chain balances of agent wallets", permissionLevel: "READ" },
    { name: "blockchain_read", description: "Read contract state and transaction receipts", permissionLevel: "READ" },
    { name: "treasury_report", description: "Read treasury, revenue and expense aggregates", permissionLevel: "READ" },
    { name: "opportunity_discover", description: "Discover and score revenue opportunities", permissionLevel: "READ" },
    { name: "task_manage", description: "Create and progress tasks", permissionLevel: "WRITE" },
    { name: "revenue_record", description: "Record verified revenue", permissionLevel: "WRITE" },
    { name: "expense_propose", description: "Propose an operating expense for policy review", permissionLevel: "PROPOSE" },
  ];

  for (const tool of tools) {
    await prisma.agentTool.upsert({
      where: { agentId_name: { agentId: agent.id, name: tool.name } },
      update: { description: tool.description, permissionLevel: tool.permissionLevel },
      create: {
        ...tool,
        agentId: agent.id,
        allowedStates: ["GENESIS", "SURVIVAL", "SUSTAINABILITY", "GROWTH", "SCALE", "MILESTONE"],
      },
    });
  }

  if (demo) {
    await seedDemoEconomics(agent.id, config.network);
  }

  console.log(`Seeded ${AGENT_NAME} (${agent.id}) on ${config.network}${demo ? " with demo economics" : ""}`);
}

async function seedDemoEconomics(agentId: string, network: string) {
  const already = await prisma.transaction.count({ where: { agentId } });
  if (already > 0) {
    console.log("Demo economics skipped: transactions already exist");
    return;
  }

  const founderWallet = await prisma.wallet.findFirst({ where: { agentId, kind: "FOUNDER" } });

  await prisma.transaction.create({
    data: {
      agentId,
      walletId: founderWallet?.id ?? null,
      type: "DEPOSIT",
      category: "founder-deposit",
      amount: 1.5,
      currency: "ETH",
      amountUsd: 4500,
      network,
      description: "[dev sample] Founder seed deposit",
      status: "RECORDED",
    },
  });

  const revenue = await prisma.transaction.create({
    data: {
      agentId,
      type: "REVENUE",
      category: "software-bounty",
      amount: 250,
      currency: "USDC",
      amountUsd: 250,
      network,
      description: "[dev sample] Completed developer bounty",
      status: "RECORDED",
    },
  });
  await prisma.revenue.create({
    data: { agentId, source: "Developer bounty board", category: "software-bounty", amountUsd: 250, transactionId: revenue.id },
  });

  const expense = await prisma.transaction.create({
    data: {
      agentId,
      type: "EXPENSE",
      category: "infrastructure",
      amount: 20,
      currency: "USDC",
      amountUsd: 20,
      network,
      description: "[dev sample] Hosting for the public dashboard",
      status: "RECORDED",
    },
  });
  await prisma.expense.create({
    data: { agentId, vendor: "Hosting provider", category: "infrastructure", amountUsd: 20, transactionId: expense.id },
  });

  await recordEvent({
    agentId,
    type: LedgerEventType.FUNDS_RECEIVED,
    summary: "[dev sample] Founder deposit recorded",
    payload: { amountUsd: 4500, currency: "ETH" },
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
