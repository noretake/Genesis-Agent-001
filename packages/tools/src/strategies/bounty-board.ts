import type { OpportunityInput } from "@genesis/shared";
import type { RevenueStrategy, StrategyContext } from "./index.js";

/**
 * Software bounty discovery.
 *
 * V0.1 has no live bounty integration, so this returns the agent's own
 * capability catalogue: work it could credibly take on, priced conservatively.
 * These are candidates for evaluation, never recorded revenue. Wire a real
 * source (e.g. an issue-bounty API) by replacing `discover`.
 */
export const bountyBoardStrategy: RevenueStrategy = {
  name: "bounty-board",
  description: "Software bounties the agent is capable of completing",
  async discover(context: StrategyContext): Promise<OpportunityInput[]> {
    const candidates: OpportunityInput[] = [
      {
        title: "Fix a typed API client bug in an open-source repo",
        description:
          "Reproduce, patch and test a reported defect in a TypeScript SDK, then submit a pull request against the bounty issue.",
        estimatedRevenueUsd: 150,
        estimatedCostUsd: 8,
        requiredCapitalUsd: 8,
        riskScore: 3,
        timeEstimateDays: 1.5,
        source: "bounty-board",
        category: "software-bounty",
      },
      {
        title: "Add test coverage to a Solidity library",
        description:
          "Write Foundry tests for uncovered branches of a public contract library and document the findings.",
        estimatedRevenueUsd: 400,
        estimatedCostUsd: 25,
        requiredCapitalUsd: 25,
        riskScore: 4,
        timeEstimateDays: 4,
        source: "bounty-board",
        category: "software-bounty",
      },
    ];

    return candidates.filter((candidate) => candidate.requiredCapitalUsd <= Math.max(0, context.availableCapitalUsd));
  },
};
