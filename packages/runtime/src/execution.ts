import { encodeFunctionData, getAddress, parseUnits, type Address } from "viem";
import { erc20Abi, resolveNetwork } from "@genesis/blockchain";
import { prisma, recordEvent, num } from "@genesis/database";
import { ActionKind, LedgerEventType, fromUsd, round2, type PriceTable } from "@genesis/shared";
import type { AgentSigner } from "@genesis/wallet";

export interface ExecutionDeps {
  agentId: string;
  network: string;
  prices: PriceTable;
  signer: AgentSigner;
}

export interface ExecutionOutcome {
  txHash: string | null;
  detail: string;
}

export class ExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExecutionError";
  }
}

type ProposalRecord = Awaited<ReturnType<typeof prisma.actionProposal.findFirstOrThrow>>;

/**
 * Applies an already-approved proposal. This function assumes the policy engine
 * has passed and (where required) a founder has approved: it performs no
 * authorisation of its own beyond sanity checks on the record.
 */
export async function executeApprovedProposal(
  proposal: ProposalRecord,
  deps: ExecutionDeps,
): Promise<ExecutionOutcome> {
  const amountUsd = round2(num(proposal.amountUsd));

  switch (proposal.kind as ActionKind) {
    case ActionKind.NO_OP:
      return { txHash: null, detail: "No action taken" };

    case ActionKind.PURSUE_OPPORTUNITY: {
      if (!proposal.opportunityId) throw new ExecutionError("PURSUE_OPPORTUNITY requires an opportunityId");
      const opportunity = await prisma.opportunity.findUnique({ where: { id: proposal.opportunityId } });
      if (!opportunity) throw new ExecutionError("Opportunity no longer exists");

      const task = await prisma.task.create({
        data: {
          agentId: deps.agentId,
          title: opportunity.title,
          description: opportunity.description,
          opportunityId: opportunity.id,
          budgetUsd: amountUsd,
          status: "IN_PROGRESS",
          startedAt: new Date(),
        },
      });
      await prisma.opportunity.update({ where: { id: opportunity.id }, data: { status: "IN_PROGRESS" } });
      await prisma.actionProposal.update({ where: { id: proposal.id }, data: { taskId: task.id } });
      await recordEvent({
        agentId: deps.agentId,
        type: LedgerEventType.TASK_CREATED,
        summary: `Task started for opportunity: ${opportunity.title}`,
        payload: { taskId: task.id, opportunityId: opportunity.id, budgetUsd: amountUsd },
      });
      return { txHash: null, detail: `Task ${task.id} started with a $${amountUsd.toFixed(2)} budget` };
    }

    case ActionKind.DISCARD_OPPORTUNITY: {
      if (!proposal.opportunityId) throw new ExecutionError("DISCARD_OPPORTUNITY requires an opportunityId");
      await prisma.opportunity.update({ where: { id: proposal.opportunityId }, data: { status: "REJECTED" } });
      return { txHash: null, detail: "Opportunity discarded" };
    }

    case ActionKind.COMPLETE_TASK: {
      if (!proposal.taskId) throw new ExecutionError("COMPLETE_TASK requires a taskId");
      const task = await prisma.task.update({
        where: { id: proposal.taskId },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
      await recordEvent({
        agentId: deps.agentId,
        type: LedgerEventType.TASK_COMPLETED,
        summary: `Task completed: ${task.title}`,
        payload: { taskId: task.id },
      });
      return { txHash: null, detail: `Task ${task.id} completed` };
    }

    case ActionKind.CREATE_TASK: {
      const task = await prisma.task.create({
        data: {
          agentId: deps.agentId,
          title: proposal.summary.slice(0, 160),
          description: proposal.expectedOutcome,
          budgetUsd: amountUsd,
          opportunityId: proposal.opportunityId,
        },
      });
      await recordEvent({
        agentId: deps.agentId,
        type: LedgerEventType.TASK_CREATED,
        summary: `Task created: ${task.title}`,
        payload: { taskId: task.id },
      });
      return { txHash: null, detail: `Task ${task.id} created` };
    }

    case ActionKind.RECORD_REVENUE: {
      const transaction = await prisma.transaction.create({
        data: {
          agentId: deps.agentId,
          type: "REVENUE",
          category: proposal.category,
          amount: amountUsd,
          currency: proposal.currency,
          amountUsd,
          network: deps.network,
          description: proposal.summary,
          status: "RECORDED",
        },
      });
      await prisma.revenue.create({
        data: {
          agentId: deps.agentId,
          source: proposal.category,
          category: proposal.category,
          amountUsd,
          transactionId: transaction.id,
          taskId: proposal.taskId,
        },
      });
      await recordEvent({
        agentId: deps.agentId,
        type: LedgerEventType.REVENUE_RECEIVED,
        summary: `Revenue recorded: ${proposal.summary}`,
        payload: { amountUsd },
      });
      return { txHash: null, detail: `Revenue of $${amountUsd.toFixed(2)} recorded` };
    }

    case ActionKind.PAY_EXPENSE:
      return payExpense(proposal, deps, amountUsd);

    default:
      throw new ExecutionError(`Unsupported action kind "${proposal.kind}"`);
  }
}

async function payExpense(
  proposal: ProposalRecord,
  deps: ExecutionDeps,
  amountUsd: number,
): Promise<ExecutionOutcome> {
  if (!proposal.destination) throw new ExecutionError("PAY_EXPENSE requires a destination");
  if (!deps.signer.canSign) {
    throw new ExecutionError(
      "No signing capability: set AGENT_WALLET_SIGNER=local with a funded testnet key to move funds",
    );
  }

  const network = resolveNetwork(deps.network);
  const to = getAddress(proposal.destination) as Address;
  const currency = proposal.currency === "ETH" ? "ETH" : "USDC";
  let txHash: string;

  if (currency === "USDC") {
    if (!network.usdc) throw new ExecutionError(`No USDC contract configured for ${deps.network}`);
    txHash = await deps.signer.sendTransaction({
      to: network.usdc,
      chainId: network.chain.id,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "transfer",
        args: [to, parseUnits(amountUsd.toFixed(6), 6)],
      }),
    });
  } else {
    const ethAmount = fromUsd(amountUsd, "ETH", deps.prices);
    txHash = await deps.signer.sendTransaction({
      to,
      chainId: network.chain.id,
      value: parseUnits(ethAmount.toFixed(18), 18),
    });
  }

  const transaction = await prisma.transaction.create({
    data: {
      agentId: deps.agentId,
      type: "EXPENSE",
      category: proposal.category,
      amount: currency === "USDC" ? amountUsd : fromUsd(amountUsd, "ETH", deps.prices),
      currency,
      amountUsd,
      txHash,
      network: deps.network,
      description: proposal.summary,
      status: "PENDING",
    },
  });
  await prisma.expense.create({
    data: {
      agentId: deps.agentId,
      vendor: proposal.summary.split(":")[0] ?? proposal.category,
      category: proposal.category,
      amountUsd,
      transactionId: transaction.id,
    },
  });
  if (proposal.taskId) {
    await prisma.task.update({ where: { id: proposal.taskId }, data: { spentUsd: { increment: amountUsd } } });
  }
  await recordEvent({
    agentId: deps.agentId,
    type: LedgerEventType.EXPENSE_PAID,
    summary: `Expense paid: ${proposal.summary} ($${amountUsd.toFixed(2)})`,
    payload: { amountUsd, txHash, destination: proposal.destination },
  });

  return { txHash, detail: `Paid $${amountUsd.toFixed(2)} in ${currency}` };
}
