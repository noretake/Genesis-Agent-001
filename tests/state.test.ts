import { describe, expect, it } from "vitest";
import { AgentState, agentCreationEligible, computeMilestone, resolveState } from "@genesis/shared";

describe("agent state", () => {
  it("maps treasury value to lifecycle state", () => {
    expect(resolveState(0)).toBe(AgentState.GENESIS);
    expect(resolveState(999)).toBe(AgentState.GENESIS);
    expect(resolveState(1_000)).toBe(AgentState.SURVIVAL);
    expect(resolveState(9_999)).toBe(AgentState.SURVIVAL);
    expect(resolveState(10_000)).toBe(AgentState.SUSTAINABILITY);
    expect(resolveState(100_000)).toBe(AgentState.GROWTH);
    expect(resolveState(1_000_000)).toBe(AgentState.SCALE);
    expect(resolveState(5_000_000)).toBe(AgentState.SCALE);
  });

  it("never regresses to a negative state on negative treasury", () => {
    expect(resolveState(-500)).toBe(AgentState.GENESIS);
  });
});

describe("milestone", () => {
  it("computes bounded progress", () => {
    expect(computeMilestone(0, 1_000_000).progressPct).toBe(0);
    expect(computeMilestone(500_000, 1_000_000).progressPct).toBe(50);
    expect(computeMilestone(2_000_000, 1_000_000).progressPct).toBe(100);
  });

  it("reports current value and reached flag", () => {
    const partial = computeMilestone(400_000, 1_000_000);
    expect(partial.currentUsd).toBe(400_000);
    expect(partial.state).toBe(AgentState.GROWTH);
    expect(partial.reached).toBe(false);
    expect(computeMilestone(1_000_000, 1_000_000).reached).toBe(true);
  });

  it("only marks child-agent eligibility once the milestone is reached", () => {
    expect(agentCreationEligible(computeMilestone(999_999, 1_000_000))).toBe(false);
    expect(agentCreationEligible(computeMilestone(1_000_000, 1_000_000))).toBe(true);
  });
});
