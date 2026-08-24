import { z } from "zod";
import { getTreasurySummary, prisma, recordEvent, num } from "@genesis/database";
import { readWalletBalance } from "@genesis/blockchain";
import { getPublicClient } from "@genesis/blockchain";
import { LedgerEventType, scoreOpportunity, round2 } from "@genesis/shared";
import { ToolRegistry, type AgentTool } from "./registry.js";
import { discoverOpportunities } from "./strategies/index.js";
import type { ToolContext } from "./context.js";

const walletBalanceTool: AgentTool<{ address?: string }, unknown> = {
  name: "wallet_balance",
  description: "Read live on-chain balances for an agent wallet",
  permission: "READ",
  schema: z.object({ address: z.string().optional() }),
  async execute(input, context) {
    const address = input.address ?? context.agentAddress;
    return readWalletBalance(address, context.network, context.prices);
  },
};

const blockchainReadTool: AgentTool<{ txHash?: string }, unknown> = {
  name: "blockchain_read",
  description: "Read chain head or a transaction receipt",
  permission: "READ",
  schema: z.object({ txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional() }),
  async execute(input, context) {
    const client = getPublicClient({ network: context.network });
    if (!input.txHash) {
      return { blockNumber: Number(await client.getBlockNumber()), network: context.network };
    }
    const receipt = await client.getTransactionReceipt({ hash: input.txHash as `0x${string}` });
    return {
      status: receipt.status,
      blockNumber: Number(receipt.blockNumber),
      gasUsed: receipt.gasUsed.toString(),
    };
  },
};

const treasuryReportTool: AgentTool<Record<string, never>, unknown> = {
  name: "treasury_report",
  description: "Read treasury, revenue, expense and milestone aggregates",
  permission: "READ",
  schema: z.object({}),
  async execute(_input, context) {
    return getTreasurySummary(context.agentId, context.milestoneTargetUsd);
  },
};

const opportunityDiscoverTool: AgentTool<Record<string, never>, unknown> = {
  name: "opportunity_discover",
  description: "Discover and score productive revenue opportunities",
  permission: "READ",
  schema: z.object({}),
  async execute(_input, context) {
    const summary = await getTreasurySummary(context.agentId, context.milestoneTargetUsd);
    const candidates = await discoverOpportunities({
      availableCapitalUsd: summary.treasuryUsd,
      network: context.network,
    });

    const stored = [];
    for (const candidate of candidates) {
      const scored = scoreOpportunity(candidate, {
        availableCapitalUsd: summary.treasuryUsd,
        minimumReserveUsd: context.policy.minimumReserveUsd,
      });

      const existing = await prisma.opportunity.findFirst({
        where: { agentId: context.agentId, title: scored.title, status: { in: ["DISCOVERED", "ANALYZED", "APPROVED", "IN_PROGRESS"] } },
      });
      if (existing) {
        stored.push(existing);
        continue;
      }

      const created = await prisma.opportunity.create({
        data: {
          agentId: context.agentId,
          title: scored.title,
          description: scored.description,
          category: scored.category,
          source: scored.source,
          estimatedRevenueUsd: scored.estimatedRevenueUsd,
          estimatedCostUsd: scored.estimatedCostUsd,
          estimatedProfitUsd: scored.estimatedProfitUsd,
          requiredCapitalUsd: scored.requiredCapitalUsd,
          riskScore: scored.riskScore,
          score: scored.score,
          timeEstimateDays: scored.timeEstimateDays,
          status: "ANALYZED",
        },
      });
      await recordEvent({
        agentId: context.agentId,
        type: LedgerEventType.OPPORTUNITY_DISCOVERED,
        summary: `Opportunity discovered: ${scored.title} (score ${scored.score.toFixed(0)})`,
        payload: { source: scored.source, estimatedProfitUsd: scored.estimatedProfitUsd },
      });
      stored.push(created);
    }

    return stored.map((opportunity) => ({
      id: opportunity.id,
      title: opportunity.title,
      category: opportunity.category,
      score: opportunity.score,
      riskScore: opportunity.riskScore,
      estimatedRevenueUsd: num(opportunity.estimatedRevenueUsd),
      estimatedCostUsd: num(opportunity.estimatedCostUsd),
      estimatedProfitUsd: num(opportunity.estimatedProfitUsd),
    }));
  },
};

const taskManageTool: AgentTool<
  { action: "create" | "start" | "complete" | "fail"; taskId?: string; title?: string; description?: string; opportunityId?: string; budgetUsd?: number },
  unknown
> = {
  name: "task_manage",
  description: "Create, start, complete or fail a task",
  permission: "WRITE",
  blockedWhenPaused: true,
  schema: z.object({
    action: z.enum(["create", "start", "complete", "fail"]),
    taskId: z.string().optional(),
    title: z.string().max(160).optional(),
    description: z.string().max(1000).optional(),
    opportunityId: z.string().optional(),
    budgetUsd: z.number().min(0).max(1_000_000).optional(),
  }),
  async execute(input, context) {
    if (input.action === "create") {
      if (!input.title) throw new Error("title is required to create a task");
      const task = await prisma.task.create({
        data: {
          agentId: context.agentId,
          title: input.title,
          description: input.description ?? input.title,
          opportunityId: input.opportunityId ?? null,
          budgetUsd: input.budgetUsd ?? 0,
        },
      });
      if (input.opportunityId) {
        await prisma.opportunity.update({ where: { id: input.opportunityId }, data: { status: "IN_PROGRESS" } });
      }
      await recordEvent({
        agentId: context.agentId,
        type: LedgerEventType.TASK_CREATED,
        summary: `Task created: ${task.title}`,
        payload: { taskId: task.id, budgetUsd: num(task.budgetUsd) },
      });
      return { taskId: task.id, status: task.status };
    }

    if (!input.taskId) throw new Error("taskId is required");
    const statusMap = { start: "IN_PROGRESS", complete: "COMPLETED", fail: "FAILED" } as const;
    const status = statusMap[input.action];
    const task = await prisma.task.update({
      where: { id: input.taskId },
      data: {
        status,
        startedAt: input.action === "start" ? new Date() : undefined,
        completedAt: input.action === "complete" ? new Date() : undefined,
      },
    });
    const eventType =
      input.action === "start"
        ? LedgerEventType.TASK_STARTED
        : input.action === "complete"
          ? LedgerEventType.TASK_COMPLETED
          : LedgerEventType.TASK_FAILED;
    await recordEvent({
      agentId: context.agentId,
      type: eventType,
      summary: `Task ${input.action}: ${task.title}`,
      payload: { taskId: task.id },
    });
    return { taskId: task.id, status: task.status };
  },
};

const revenueRecordTool: AgentTool<
  { source: string; category: string; amountUsd: number; currency: "USD" | "USDC" | "ETH"; amount: number; txHash?: string; taskId?: string; description: string },
  unknown
> = {
  name: "revenue_record",
  description: "Record verified revenue received by the agent",
  permission: "WRITE",
  blockedWhenPaused: true,
  schema: z.object({
    source: z.string().max(160),
    category: z.string().max(64),
    amountUsd: z.number().positive().max(1_000_000),
    currency: z.enum(["USD", "USDC", "ETH"]),
    amount: z.number().positive(),
    txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional(),
    taskId: z.string().optional(),
    description: z.string().max(280),
  }),
  async execute(input, context) {
    const transaction = await prisma.transaction.create({
      data: {
        agentId: context.agentId,
        type: "REVENUE",
        category: input.category,
        amount: input.amount,
        currency: input.currency,
        amountUsd: round2(input.amountUsd),
        txHash: input.txHash ?? null,
        network: context.network,
        description: input.description,
        status: input.txHash ? "CONFIRMED" : "RECORDED",
      },
    });
    const revenue = await prisma.revenue.create({
      data: {
        agentId: context.agentId,
        source: input.source,
        category: input.category,
        amountUsd: round2(input.amountUsd),
        transactionId: transaction.id,
        taskId: input.taskId ?? null,
      },
    });
    if (input.taskId) {
      await prisma.task.update({
        where: { id: input.taskId },
        data: { earnedUsd: { increment: round2(input.amountUsd) } },
      });
    }
    await recordEvent({
      agentId: context.agentId,
      type: LedgerEventType.REVENUE_RECEIVED,
      summary: `Revenue recorded: ${input.description}`,
      payload: { amountUsd: round2(input.amountUsd), source: input.source, txHash: input.txHash ?? null },
    });
    return { revenueId: revenue.id, transactionId: transaction.id };
  },
};

/**
 * Expense and transaction tools deliberately only create *proposals*: the
 * runtime routes them through the policy engine and, when required, human
 * approval before any value moves.
 */
const expenseProposeTool: AgentTool<
  { vendor: string; category: string; amountUsd: number; destination: string; description: string },
  unknown
> = {
  name: "expense_propose",
  description: "Propose an operating expense for policy review (never pays directly)",
  permission: "PROPOSE",
  blockedWhenPaused: true,
  schema: z.object({
    vendor: z.string().max(160),
    category: z.string().max(64),
    amountUsd: z.number().positive().max(1_000_000),
    destination: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
    description: z.string().max(280),
  }),
  async execute(input, context) {
    const proposal = await prisma.actionProposal.create({
      data: {
        agentId: context.agentId,
        kind: "PAY_EXPENSE",
        summary: `${input.vendor}: ${input.description}`,
        category: input.category,
        amountUsd: round2(input.amountUsd),
        currency: "USDC",
        destination: input.destination.toLowerCase(),
        network: context.network,
        expectedOutcome: `Operating expense paid to ${input.vendor}`,
        status: "PROPOSED",
      },
    });
    await recordEvent({
      agentId: context.agentId,
      type: LedgerEventType.TRANSACTION_PROPOSED,
      summary: `Expense proposed: ${input.description} ($${round2(input.amountUsd)})`,
      payload: { proposalId: proposal.id, amountUsd: round2(input.amountUsd) },
    });
    return { proposalId: proposal.id, status: proposal.status };
  },
};

export function createToolRegistry(): ToolRegistry {
  return new ToolRegistry()
    .register(walletBalanceTool)
    .register(blockchainReadTool)
    .register(treasuryReportTool)
    .register(opportunityDiscoverTool)
    .register(taskManageTool)
    .register(revenueRecordTool)
    .register(expenseProposeTool);
}

export type { ToolContext };
