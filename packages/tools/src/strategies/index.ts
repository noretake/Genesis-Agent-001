import type { OpportunityInput } from "@genesis/shared";
import { bountyBoardStrategy } from "./bounty-board.js";
import { serviceCatalogStrategy } from "./service-catalog.js";

export interface StrategyContext {
  availableCapitalUsd: number;
  network: string;
}

/** Revenue strategies are plugins: add a module and register it here. */
export interface RevenueStrategy {
  name: string;
  description: string;
  discover(context: StrategyContext): Promise<OpportunityInput[]>;
}

export const REVENUE_STRATEGIES: RevenueStrategy[] = [bountyBoardStrategy, serviceCatalogStrategy];

export async function discoverOpportunities(context: StrategyContext): Promise<OpportunityInput[]> {
  const results = await Promise.all(
    REVENUE_STRATEGIES.map(async (strategy) => {
      try {
        return await strategy.discover(context);
      } catch {
        return [];
      }
    }),
  );
  return results.flat();
}

export { bountyBoardStrategy, serviceCatalogStrategy };
