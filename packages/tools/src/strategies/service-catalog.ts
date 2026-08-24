import type { OpportunityInput } from "@genesis/shared";
import type { RevenueStrategy, StrategyContext } from "./index.js";

/**
 * Productive services the agent can operate itself (data, automation,
 * developer infrastructure). Same contract as the bounty strategy: candidates
 * only, priced from expected infrastructure cost.
 */
export const serviceCatalogStrategy: RevenueStrategy = {
  name: "service-catalog",
  description: "Recurring digital services the agent can operate",
  async discover(_context: StrategyContext): Promise<OpportunityInput[]> {
    return [
      {
        title: "Operate a public testnet analytics API",
        description:
          "Serve indexed Base Sepolia contract metrics behind a metered API with a free tier and paid keys.",
        estimatedRevenueUsd: 60,
        estimatedCostUsd: 12,
        requiredCapitalUsd: 12,
        riskScore: 3,
        timeEstimateDays: 3,
        source: "service-catalog",
        category: "developer-infrastructure",
      },
      {
        title: "Publish a weekly agent-economy dataset",
        description:
          "Aggregate public on-chain agent activity into a cleaned dataset with a paid download tier.",
        estimatedRevenueUsd: 90,
        estimatedCostUsd: 6,
        requiredCapitalUsd: 6,
        riskScore: 5,
        timeEstimateDays: 2,
        source: "service-catalog",
        category: "data-services",
      },
    ];
  },
};
