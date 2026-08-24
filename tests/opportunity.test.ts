import { describe, expect, it } from "vitest";
import { scoreOpportunity, type OpportunityInput } from "@genesis/shared";

const CONTEXT = { availableCapitalUsd: 1_000, minimumReserveUsd: 100 };

function opportunity(overrides: Partial<OpportunityInput> = {}): OpportunityInput {
  return {
    title: "Fix a failing test suite",
    description: "Bounty for repairing CI on an open-source repository",
    estimatedRevenueUsd: 400,
    estimatedCostUsd: 40,
    requiredCapitalUsd: 40,
    riskScore: 3,
    timeEstimateDays: 2,
    source: "bounty-board",
    category: "software-bounty",
    ...overrides,
  };
}

describe("opportunity scoring", () => {
  it("computes profit and stays within 0-100", () => {
    const scored = scoreOpportunity(opportunity(), CONTEXT);
    expect(scored.estimatedProfitUsd).toBe(360);
    expect(scored.score).toBeGreaterThan(0);
    expect(scored.score).toBeLessThanOrEqual(100);
  });

  it("prefers higher margin at equal risk", () => {
    const thin = scoreOpportunity(opportunity({ estimatedCostUsd: 380 }), CONTEXT);
    const fat = scoreOpportunity(opportunity({ estimatedCostUsd: 20 }), CONTEXT);
    expect(fat.score).toBeGreaterThan(thin.score);
  });

  it("penalises risk", () => {
    const safe = scoreOpportunity(opportunity({ riskScore: 1 }), CONTEXT);
    const risky = scoreOpportunity(opportunity({ riskScore: 10 }), CONTEXT);
    expect(safe.score).toBeGreaterThan(risky.score);
  });

  it("marks work that breaches the reserve as infeasible and penalises it", () => {
    const unaffordable = scoreOpportunity(opportunity({ requiredCapitalUsd: 950 }), CONTEXT);
    const affordable = scoreOpportunity(opportunity(), CONTEXT);
    expect(unaffordable.capitalFeasible).toBe(false);
    expect(affordable.capitalFeasible).toBe(true);
    expect(unaffordable.score).toBeLessThan(affordable.score);
  });

  it("never scores negative profit work above break-even work", () => {
    const loss = scoreOpportunity(opportunity({ estimatedRevenueUsd: 10, estimatedCostUsd: 100 }), CONTEXT);
    const breakEven = scoreOpportunity(opportunity({ estimatedRevenueUsd: 100, estimatedCostUsd: 100 }), CONTEXT);
    expect(loss.score).toBeLessThanOrEqual(breakEven.score);
  });
});
