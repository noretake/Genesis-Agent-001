import { readWalletBalance } from "@genesis/blockchain";
import { getActivePolicy, getTreasurySummary, listEvents, num, prisma, requireAgent } from "@genesis/database";
import { loadRuntimeConfig } from "@genesis/shared";

export const config = loadRuntimeConfig();

export async function getAgentOrNull() {
  try {
    return await requireAgent();
  } catch {
    return null;
  }
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;

export async function getDashboardData() {
  const agent = await requireAgent();
  const [summary, policy, events, opportunities, tasks, proposals, approvals, decisions] = await Promise.all([
    getTreasurySummary(agent.id, config.milestoneTargetUsd),
    getActivePolicy(agent.id),
    listEvents(agent.id, 25),
    prisma.opportunity.findMany({ where: { agentId: agent.id }, orderBy: { score: "desc" }, take: 25 }),
    prisma.task.findMany({ where: { agentId: agent.id }, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.actionProposal.findMany({ where: { agentId: agent.id }, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.approvalRequest.findMany({
      where: { agentId: agent.id },
      include: { proposal: true },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.agentDecision.findMany({ where: { agentId: agent.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);

  return { agent, summary, policy, events, opportunities, tasks, proposals, approvals, decisions };
}

export async function getTransactions(limit = 50) {
  const agent = await requireAgent();
  return prisma.transaction.findMany({ where: { agentId: agent.id }, orderBy: { createdAt: "desc" }, take: limit });
}

export async function getWalletBalances() {
  const agent = await requireAgent();
  return Promise.all(
    agent.wallets.map(async (wallet) => ({
      wallet,
      balance: await readWalletBalance(wallet.address, config.network, config.prices),
    })),
  );
}

/** Daily revenue/expense series for the economics charts. */
export async function getDailySeries(days = 30) {
  const agent = await requireAgent();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const transactions = await prisma.transaction.findMany({
    where: { agentId: agent.id, createdAt: { gte: since } },
    orderBy: { createdAt: "asc" },
  });

  const buckets = new Map<string, { day: string; revenue: number; expenses: number }>();
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(Date.now() - offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    buckets.set(day, { day, revenue: 0, expenses: 0 });
  }

  for (const transaction of transactions) {
    const day = transaction.createdAt.toISOString().slice(0, 10);
    const bucket = buckets.get(day);
    if (!bucket) continue;
    const amount = num(transaction.amountUsd);
    if (transaction.type === "REVENUE" || transaction.type === "DEPOSIT") bucket.revenue += amount;
    else bucket.expenses += amount;
  }

  let cumulative = 0;
  return [...buckets.values()].map((bucket) => {
    cumulative += bucket.revenue - bucket.expenses;
    return { ...bucket, net: Number(cumulative.toFixed(2)) };
  });
}
