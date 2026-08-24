import { describe, expect, it } from "vitest";
import { HeuristicLLM, SYSTEM_PROMPT } from "@genesis/ai";
import { PolicyEngine } from "@genesis/policy";
import { proposalsSchema } from "@genesis/runtime";
import { ActionKind, AgentState, DEFAULT_POLICY } from "@genesis/shared";
import type { ActionProposal } from "@genesis/shared";

const OBSERVATION = {
  state: AgentState.GENESIS,
  treasuryUsd: 400,
  runwayDays: 40,
  revenue30dUsd: 300,
  expenses30dUsd: 100,
  spentTodayUsd: 0,
  openTasks: 0,
  pendingOpportunities: 1,
  milestoneProgressPct: 0.04,
  network: "base-sepolia",
};

const OPPORTUNITY = {
  id: "opp-1",
  title: "Fix a failing CI pipeline",
  score: 72,
  estimatedRevenueUsd: 200,
  estimatedCostUsd: 10,
  estimatedProfitUsd: 190,
  riskScore: 3,
  category: "software-bounty",
};

async function propose(payload: Record<string, unknown>): Promise<ActionProposal[]> {
  const llm = new HeuristicLLM();
  const { proposals } = await llm.run({
    task: "PROPOSE",
    systemPrompt: SYSTEM_PROMPT,
    schema: proposalsSchema,
    payload,
  });
  return proposals.map((proposal) => ({
    ...proposal,
    destination: proposal.destination ?? null,
    opportunityId: proposal.opportunityId ?? null,
    taskId: proposal.taskId ?? null,
  }));
}

describe("reasoning → policy pipeline", () => {
  it("turns a scored opportunity into a policy-checkable proposal", async () => {
    const proposals = await propose({
      observation: OBSERVATION,
      opportunities: [OPPORTUNITY],
      reserveUsd: DEFAULT_POLICY.minimumReserveUsd,
    });

    expect(proposals).toHaveLength(1);
    const [first] = proposals;
    expect(first?.kind).toBe(ActionKind.PURSUE_OPPORTUNITY);
    expect(first?.opportunityId).toBe("opp-1");

    const decision = new PolicyEngine(DEFAULT_POLICY).evaluate(first!, {
      state: AgentState.GENESIS,
      paused: false,
      treasuryUsd: OBSERVATION.treasuryUsd,
      spentTodayUsd: 0,
    });
    expect(decision.outcome).toBe("ALLOW");
  });

  it("proposes a no-op when nothing productive is available", async () => {
    const proposals = await propose({ observation: OBSERVATION, opportunities: [], reserveUsd: 100 });
    expect(proposals[0]?.kind).toBe(ActionKind.NO_OP);
    expect(proposals[0]?.amountUsd).toBe(0);
  });

  it("never lets a proposal choose a network the policy does not allow", async () => {
    const proposals = await propose({
      observation: { ...OBSERVATION, network: "ethereum-mainnet" },
      opportunities: [OPPORTUNITY],
      reserveUsd: 100,
    });
    const decision = new PolicyEngine(DEFAULT_POLICY).evaluate(proposals[0]!, {
      state: AgentState.GENESIS,
      paused: false,
      treasuryUsd: 10_000,
      spentTodayUsd: 0,
    });
    expect(decision.outcome).toBe("DENY");
    expect(decision.reasons).toContain("NETWORK_NOT_ALLOWED");
  });
});
