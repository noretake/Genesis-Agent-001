import { AgentState, type MilestoneProgress } from "./types.js";

export interface StateBand {
  state: AgentState;
  minUsd: number;
  /** Exclusive upper bound; Infinity for the terminal band. */
  maxUsd: number;
  label: string;
}

/** Configurable state machine. Bands must be contiguous and ascending. */
export const DEFAULT_STATE_BANDS: StateBand[] = [
  { state: AgentState.GENESIS, minUsd: 0, maxUsd: 1_000, label: "Genesis" },
  { state: AgentState.SURVIVAL, minUsd: 1_000, maxUsd: 10_000, label: "Survival" },
  { state: AgentState.SUSTAINABILITY, minUsd: 10_000, maxUsd: 100_000, label: "Sustainability" },
  { state: AgentState.GROWTH, minUsd: 100_000, maxUsd: 1_000_000, label: "Growth" },
  { state: AgentState.SCALE, minUsd: 1_000_000, maxUsd: Number.POSITIVE_INFINITY, label: "Scale" },
];

export const DEFAULT_MILESTONE_TARGET_USD = 1_000_000;

export function resolveState(treasuryUsd: number, bands: StateBand[] = DEFAULT_STATE_BANDS): AgentState {
  const value = Math.max(0, treasuryUsd);
  for (const band of bands) {
    if (value >= band.minUsd && value < band.maxUsd) return band.state;
  }
  const last = bands[bands.length - 1];
  return last ? last.state : AgentState.GENESIS;
}

export function computeMilestone(
  treasuryUsd: number,
  targetUsd: number = DEFAULT_MILESTONE_TARGET_USD,
  bands: StateBand[] = DEFAULT_STATE_BANDS,
): MilestoneProgress {
  const currentUsd = Math.max(0, treasuryUsd);
  const target = targetUsd > 0 ? targetUsd : DEFAULT_MILESTONE_TARGET_USD;
  const progressPct = Math.min(100, (currentUsd / target) * 100);
  return {
    targetUsd: target,
    currentUsd,
    progressPct,
    reached: currentUsd >= target,
    state: resolveState(currentUsd, bands),
  };
}

/**
 * Reaching the milestone does not unlock spending authority; it only marks
 * eligibility for a governance transition that a founder must action.
 */
export function agentCreationEligible(progress: MilestoneProgress): boolean {
  return progress.reached;
}
