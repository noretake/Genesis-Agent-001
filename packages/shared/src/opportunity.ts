export interface OpportunityInput {
  title: string;
  description: string;
  estimatedRevenueUsd: number;
  estimatedCostUsd: number;
  requiredCapitalUsd: number;
  /** 1 (safe) to 10 (very risky). */
  riskScore: number;
  timeEstimateDays: number;
  source: string;
  category: string;
}

export interface ScoredOpportunity extends OpportunityInput {
  estimatedProfitUsd: number;
  /** 0-100 composite ranking. Higher is better. */
  score: number;
  /** True when required capital breaches the reserve floor. */
  capitalFeasible: boolean;
}

export interface ScoringContext {
  availableCapitalUsd: number;
  minimumReserveUsd: number;
}

/**
 * Deterministic scoring so the ranking of opportunities cannot be manipulated
 * by model output. Profit margin and speed increase the score; risk and
 * capital intensity reduce it.
 */
export function scoreOpportunity(input: OpportunityInput, context: ScoringContext): ScoredOpportunity {
  const estimatedProfitUsd = round2(input.estimatedRevenueUsd - input.estimatedCostUsd);
  const margin = input.estimatedRevenueUsd > 0 ? estimatedProfitUsd / input.estimatedRevenueUsd : 0;
  const risk = clamp(input.riskScore, 1, 10);
  const days = Math.max(0.5, input.timeEstimateDays);

  const spendable = Math.max(0, context.availableCapitalUsd - context.minimumReserveUsd);
  const capitalFeasible = input.requiredCapitalUsd <= spendable;

  const marginScore = clamp(margin, 0, 1) * 45;
  const profitScore = clamp(estimatedProfitUsd / 1000, 0, 1) * 25;
  const speedScore = clamp(1 / days, 0, 1) * 15;
  const riskPenalty = ((risk - 1) / 9) * 25;
  const capitalPenalty = capitalFeasible ? 0 : 20;

  const score = clamp(
    round2(marginScore + profitScore + speedScore + 20 - riskPenalty - capitalPenalty),
    0,
    100,
  );

  return { ...input, estimatedProfitUsd, score, capitalFeasible };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
