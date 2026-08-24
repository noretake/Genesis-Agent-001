/**
 * End-to-end runtime test: reasoning → tools → policy → ledger.
 *
 * It needs a seeded database, so it self-skips when DATABASE_URL is absent
 * (`npm run db:push && npm run db:seed` to enable it).
 */
import { afterAll, describe, expect, it } from "vitest";
import { prisma, requireAgent } from "@genesis/database";
import { bootstrapRuntime } from "@genesis/runtime";
import { ProposalStatus } from "@genesis/shared";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)("agent runtime cycle", () => {
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("records an auditable decision for every cycle", async () => {
    const { runtime } = await bootstrapRuntime();
    const cycle = await runtime.runCycle();

    expect(cycle.observation.network).toBe("base-sepolia");
    expect(cycle.analysis.summary.length).toBeGreaterThan(0);
    expect(cycle.plan.steps.length).toBeGreaterThan(0);

    const decision = await prisma.agentDecision.findUnique({ where: { id: cycle.decisionId } });
    expect(decision).not.toBeNull();
    expect(decision?.decisionSummary.length).toBeGreaterThan(0);
  });

  it("never executes money movement with a read-only signer", async () => {
    const { runtime, deps } = await bootstrapRuntime();
    expect(deps.signer.canSign).toBe(false);

    const cycle = await runtime.runCycle();
    for (const result of cycle.results) {
      expect(result.txHash).toBeNull();
    }
  });

  it("records every proposal, including denied ones, in the audit trail", async () => {
    const agent = await requireAgent();
    const { runtime } = await bootstrapRuntime();
    const before = await prisma.actionProposal.count({ where: { agentId: agent.id } });
    await runtime.runCycle();
    const after = await prisma.actionProposal.count({ where: { agentId: agent.id } });
    expect(after).toBeGreaterThan(before);
  });

  it("blocks all action while paused", async () => {
    const agent = await requireAgent();
    await prisma.agent.update({ where: { id: agent.id }, data: { paused: true } });
    try {
      const { runtime } = await bootstrapRuntime();
      const cycle = await runtime.runCycle();
      for (const result of cycle.results) {
        expect(result.status).toBe(ProposalStatus.REJECTED);
      }
    } finally {
      await prisma.agent.update({ where: { id: agent.id }, data: { paused: false } });
    }
  });
});
