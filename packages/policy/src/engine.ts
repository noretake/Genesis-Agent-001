import {
  ActionKind,
  AgentState,
  actionProposalSchema,
  type ActionProposal,
  type PolicyConfig,
} from "@genesis/shared";

export type PolicyOutcome = "ALLOW" | "REQUIRE_APPROVAL" | "DENY";

export interface PolicyDecision {
  outcome: PolicyOutcome;
  /** Machine-readable rule identifiers, safe to publish in the audit log. */
  reasons: string[];
}

export interface PolicyContext {
  state: AgentState;
  paused: boolean;
  treasuryUsd: number;
  spentTodayUsd: number;
  /** States in which the agent is allowed to spend at all. */
  spendableStates?: AgentState[];
}

/** Actions that move value out of the agent's control on-chain. */
const OUTBOUND_KINDS = new Set<ActionKind>([ActionKind.PAY_EXPENSE]);

/** Actions that commit capital without immediately moving it. */
const CAPITAL_KINDS = new Set<ActionKind>([ActionKind.PURSUE_OPPORTUNITY]);

const DEFAULT_SPENDABLE_STATES: AgentState[] = [
  AgentState.GENESIS,
  AgentState.SURVIVAL,
  AgentState.SUSTAINABILITY,
  AgentState.GROWTH,
  AgentState.SCALE,
  AgentState.MILESTONE,
];

/**
 * Deterministic gate between agent intent and money movement.
 *
 * Properties this class must preserve:
 * - it never consults the LLM;
 * - it fails closed (any unknown or malformed proposal is denied);
 * - DENY can never be downgraded by later rules.
 */
export class PolicyEngine {
  constructor(private readonly config: PolicyConfig) {}

  get policy(): PolicyConfig {
    return this.config;
  }

  evaluate(rawProposal: ActionProposal, context: PolicyContext): PolicyDecision {
    const parsed = actionProposalSchema.safeParse(rawProposal);
    if (!parsed.success) {
      return { outcome: "DENY", reasons: ["MALFORMED_PROPOSAL"] };
    }
    const proposal = parsed.data;
    const reasons: string[] = [];
    let requiresApproval = false;

    if (context.paused) {
      return { outcome: "DENY", reasons: ["SYSTEM_PAUSED"] };
    }

    if (!this.config.allowedNetworks.includes(proposal.network)) {
      return { outcome: "DENY", reasons: ["NETWORK_NOT_ALLOWED"] };
    }

    const committed = proposal.amountUsd > 0;
    const movesValue = OUTBOUND_KINDS.has(proposal.kind) && committed;
    const commitsCapital = movesValue || (CAPITAL_KINDS.has(proposal.kind) && committed);

    if (commitsCapital) {
      const spendableStates = context.spendableStates ?? DEFAULT_SPENDABLE_STATES;
      if (!spendableStates.includes(context.state)) {
        return { outcome: "DENY", reasons: ["STATE_NOT_PERMITTED_TO_SPEND"] };
      }

      if (!this.config.allowedAssets.includes(proposal.currency)) {
        return { outcome: "DENY", reasons: ["ASSET_NOT_ALLOWED"] };
      }

      if (proposal.amountUsd > this.config.maxTransactionUsd) {
        return { outcome: "DENY", reasons: ["EXCEEDS_MAX_TRANSACTION"] };
      }

      if (context.spentTodayUsd + proposal.amountUsd > this.config.maxDailySpendUsd) {
        return { outcome: "DENY", reasons: ["EXCEEDS_DAILY_LIMIT"] };
      }

      if (context.treasuryUsd - proposal.amountUsd < this.config.minimumReserveUsd) {
        return { outcome: "DENY", reasons: ["BREACHES_MINIMUM_RESERVE"] };
      }

      if (proposal.amountUsd > this.config.requireApprovalAboveUsd) {
        requiresApproval = true;
        reasons.push("ABOVE_AUTONOMOUS_LIMIT");
      }
    }

    if (movesValue) {
      const destination = proposal.destination?.toLowerCase() ?? "";
      if (destination.length === 0) {
        return { outcome: "DENY", reasons: ["DESTINATION_REQUIRED"] };
      }
      if (this.config.allowedDestinations.length === 0) {
        return { outcome: "DENY", reasons: ["NO_DESTINATION_ALLOWLIST_CONFIGURED"] };
      }
      if (!this.config.allowedDestinations.includes(destination)) {
        return { outcome: "DENY", reasons: ["DESTINATION_NOT_ALLOWLISTED"] };
      }
    }

    if (proposal.kind === ActionKind.NO_OP) {
      reasons.push("NO_OP");
    }

    return { outcome: requiresApproval ? "REQUIRE_APPROVAL" : "ALLOW", reasons };
  }
}
