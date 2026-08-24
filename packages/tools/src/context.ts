import type { AgentState, PolicyConfig, PriceTable } from "@genesis/shared";

export interface ToolContext {
  agentId: string;
  network: string;
  state: AgentState;
  paused: boolean;
  prices: PriceTable;
  milestoneTargetUsd: number;
  policy: PolicyConfig;
  agentAddress: string;
  treasuryAddress: string | null;
}
