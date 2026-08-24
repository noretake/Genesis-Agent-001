import { AgentState, computeMilestone, runwayDays, round2, type MilestoneProgress } from "@genesis/shared";
import { prisma } from "./client.js";
import { num } from "./decimal.js";

export interface TreasurySummary {
  treasuryUsd: number;
  revenueTotalUsd: number;
  expenseTotalUsd: number;
  netUsd: number;
  revenue30dUsd: number;
  expenses30dUsd: number;
  depositsUsd: number;
  burnPerDayUsd: number;
  runwayDays: number;
  spentTodayUsd: number;
  milestone: MilestoneProgress;
  state: AgentState;
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function startOfToday(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function sumUsd(where: Parameters<typeof prisma.transaction.aggregate>[0]["where"]): Promise<number> {
  const result = await prisma.transaction.aggregate({ where, _sum: { amountUsd: true } });
  return round2(num(result._sum.amountUsd));
}

/**
 * Treasury value is derived from recorded transactions, not from model output.
 * Deposits and revenue add; expenses and gas subtract.
 */
export async function getTreasurySummary(
  agentId: string,
  milestoneTargetUsd: number,
): Promise<TreasurySummary> {
  const [revenueTotalUsd, depositsUsd, expenseTotalUsd, revenue30dUsd, expenses30dUsd, spentTodayUsd] =
    await Promise.all([
      sumUsd({ agentId, type: "REVENUE" }),
      sumUsd({ agentId, type: "DEPOSIT" }),
      sumUsd({ agentId, type: { in: ["EXPENSE", "GAS"] } }),
      sumUsd({ agentId, type: "REVENUE", createdAt: { gte: daysAgo(30) } }),
      sumUsd({ agentId, type: { in: ["EXPENSE", "GAS"] }, createdAt: { gte: daysAgo(30) } }),
      sumUsd({ agentId, type: { in: ["EXPENSE", "GAS"] }, createdAt: { gte: startOfToday() } }),
    ]);

  const treasuryUsd = round2(revenueTotalUsd + depositsUsd - expenseTotalUsd);
  const burnPerDayUsd = round2(expenses30dUsd / 30);
  const milestone = computeMilestone(treasuryUsd, milestoneTargetUsd);

  return {
    treasuryUsd,
    revenueTotalUsd,
    expenseTotalUsd,
    netUsd: round2(revenueTotalUsd - expenseTotalUsd),
    revenue30dUsd,
    expenses30dUsd,
    depositsUsd,
    burnPerDayUsd,
    runwayDays: runwayDays(treasuryUsd, burnPerDayUsd),
    spentTodayUsd,
    milestone,
    state: milestone.state,
  };
}

export async function snapshotTreasury(agentId: string, summary: TreasurySummary, minimumReserveUsd: number) {
  return prisma.treasurySnapshot.create({
    data: {
      agentId,
      treasuryUsd: summary.treasuryUsd,
      operatingUsd: Math.max(0, round2(summary.treasuryUsd - minimumReserveUsd)),
      reserveUsd: Math.min(summary.treasuryUsd, minimumReserveUsd),
      revenue30dUsd: summary.revenue30dUsd,
      expenses30dUsd: summary.expenses30dUsd,
      runwayDays: Number.isFinite(summary.runwayDays) ? summary.runwayDays : 9999,
      state: summary.state,
    },
  });
}
