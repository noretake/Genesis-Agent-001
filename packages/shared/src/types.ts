import { z } from "zod";

/** Economic lifecycle of an agent. Derived from metrics — never chosen by the LLM. */
export enum AgentState {
  GENESIS = "GENESIS",
  SURVIVAL = "SURVIVAL",
  SUSTAINABILITY = "SUSTAINABILITY",
  GROWTH = "GROWTH",
  SCALE = "SCALE",
  MILESTONE = "MILESTONE",
  AGENT_CREATION = "AGENT_CREATION",
}

export enum LedgerEventType {
  AGENT_CREATED = "AGENT_CREATED",
  WALLET_CREATED = "WALLET_CREATED",
  FUNDS_RECEIVED = "FUNDS_RECEIVED",
  FUNDS_SENT = "FUNDS_SENT",
  REVENUE_RECEIVED = "REVENUE_RECEIVED",
  EXPENSE_PAID = "EXPENSE_PAID",
  OPPORTUNITY_DISCOVERED = "OPPORTUNITY_DISCOVERED",
  TASK_CREATED = "TASK_CREATED",
  TASK_STARTED = "TASK_STARTED",
  TASK_COMPLETED = "TASK_COMPLETED",
  TASK_FAILED = "TASK_FAILED",
  TRANSACTION_PROPOSED = "TRANSACTION_PROPOSED",
  TRANSACTION_APPROVED = "TRANSACTION_APPROVED",
  TRANSACTION_REJECTED = "TRANSACTION_REJECTED",
  MILESTONE_PROGRESS = "MILESTONE_PROGRESS",
  MILESTONE_REACHED = "MILESTONE_REACHED",
  SYSTEM_PAUSED = "SYSTEM_PAUSED",
  SYSTEM_RESUMED = "SYSTEM_RESUMED",
  POLICY_UPDATED = "POLICY_UPDATED",
}

export enum ActionKind {
  PAY_EXPENSE = "PAY_EXPENSE",
  RECORD_REVENUE = "RECORD_REVENUE",
  CREATE_TASK = "CREATE_TASK",
  COMPLETE_TASK = "COMPLETE_TASK",
  PURSUE_OPPORTUNITY = "PURSUE_OPPORTUNITY",
  DISCARD_OPPORTUNITY = "DISCARD_OPPORTUNITY",
  NO_OP = "NO_OP",
}

export enum ProposalStatus {
  PROPOSED = "PROPOSED",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
  AWAITING_APPROVAL = "AWAITING_APPROVAL",
  EXECUTED = "EXECUTED",
  FAILED = "FAILED",
}

export type Currency = "USD" | "USDC" | "ETH";

/** A financial action the agent wants to take. Never executed before a policy check. */
export const actionProposalSchema = z.object({
  kind: z.nativeEnum(ActionKind),
  /** Human-readable, audit-friendly summary. No chain-of-thought. */
  summary: z.string().min(1).max(280),
  category: z.string().min(1).max(64),
  /** USD-denominated value of the action; 0 for non-financial actions. */
  amountUsd: z.number().min(0),
  currency: z.custom<Currency>((v) => v === "USD" || v === "USDC" || v === "ETH"),
  /** Destination address for outbound value, if any. */
  destination: z.string().nullable().default(null),
  network: z.string(),
  opportunityId: z.string().nullable().default(null),
  taskId: z.string().nullable().default(null),
  expectedOutcome: z.string().max(280),
});

export type ActionProposal = z.infer<typeof actionProposalSchema>;

export interface Observation {
  observedAt: Date;
  state: AgentState;
  paused: boolean;
  network: string;
  treasuryUsd: number;
  operatingWalletUsd: number;
  revenue30dUsd: number;
  expenses30dUsd: number;
  burnPerDayUsd: number;
  runwayDays: number;
  spentTodayUsd: number;
  openTasks: number;
  pendingOpportunities: number;
  pendingApprovals: number;
  milestone: MilestoneProgress;
}

export interface Analysis {
  /** Short auditable summary — not raw model reasoning. */
  summary: string;
  concerns: string[];
  strengths: string[];
  /** 0-100, how healthy the agent's finances are. */
  healthScore: number;
}

export interface Plan {
  objective: string;
  steps: string[];
  /** Concise rationale suitable for public audit. */
  rationale: string;
}

export interface ActionResult {
  proposal: ActionProposal;
  status: ProposalStatus;
  txHash: string | null;
  detail: string;
  proposalId: string;
}

export interface Evaluation {
  proposalId: string;
  successful: boolean;
  financialImpactUsd: number;
  lesson: string;
}

export interface MilestoneProgress {
  targetUsd: number;
  currentUsd: number;
  progressPct: number;
  reached: boolean;
  state: AgentState;
}

export interface AutonomousAgent {
  observe(): Promise<Observation>;
  analyze(observation: Observation): Promise<Analysis>;
  plan(analysis: Analysis): Promise<Plan>;
  propose(plan: Plan): Promise<ActionProposal[]>;
  execute(action: ActionProposal): Promise<ActionResult>;
  evaluate(result: ActionResult): Promise<Evaluation>;
}
