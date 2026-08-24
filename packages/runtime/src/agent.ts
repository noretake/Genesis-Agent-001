import type { AgentLLM } from "@genesis/ai";
import { SYSTEM_PROMPT } from "@genesis/ai";
import {
  getTreasurySummary,
  num,
  prisma,
  recordEvent,
  requireAgent,
  snapshotTreasury,
} from "@genesis/database";
import { PolicyEngine, type PolicyDecision } from "@genesis/policy";
import {
  ActionKind,
  LedgerEventType,
  ProposalStatus,
  actionProposalSchema,
  round2,
  type ActionProposal,
  type ActionResult,
  type Analysis,
  type AutonomousAgent,
  type Evaluation,
  type Observation,
  type Plan,
  type PolicyConfig,
  type PriceTable,
} from "@genesis/shared";
import type { ToolContext, ToolRegistry } from "@genesis/tools";
import type { AgentSigner } from "@genesis/wallet";
import { ExecutionError, executeApprovedProposal } from "./execution.js";
import { analysisSchema, planSchema, proposalsSchema } from "./schemas.js";

export interface RuntimeDeps {
  agentId: string;
  network: string;
  prices: PriceTable;
  milestoneTargetUsd: number;
  policy: PolicyConfig;
  llm: AgentLLM;
  registry: ToolRegistry;
  signer: AgentSigner;
  toolContext: ToolContext;
  log?: (message: string) => void;
}

/** Stand-in for unbounded runway so payloads stay JSON-serialisable. */
const MAX_REPORTED_RUNWAY_DAYS = 3650;

export interface CycleReport {
  observation: Observation;
  analysis: Analysis;
  plan: Plan;
  proposals: ActionProposal[];
  results: ActionResult[];
  evaluations: Evaluation[];
  decisionId: string;
}

/**
 * The agent loop: observe → analyze → plan → propose → policy → execute →
 * verify → record → learn. Reasoning is advisory; the policy engine and the
 * database are the only authorities on what actually happens.
 */
export class GenesisAgentRuntime implements AutonomousAgent {
  private readonly engine: PolicyEngine;
  private decisionId: string | null = null;
  private lastObservation: Observation | null = null;

  constructor(private readonly deps: RuntimeDeps) {
    this.engine = new PolicyEngine(deps.policy);
  }

  private log(message: string): void {
    this.deps.log?.(message);
  }

  async observe(): Promise<Observation> {
    const agent = await requireAgent();
    const summary = await getTreasurySummary(this.deps.agentId, this.deps.milestoneTargetUsd);

    if (!agent.paused) {
      try {
        await this.deps.registry.invoke("opportunity_discover", {}, this.deps.toolContext);
      } catch (error) {
        this.log(`opportunity discovery skipped: ${(error as Error).message}`);
      }
    }

    const [openTasks, pendingOpportunities, pendingApprovals, operatingWallet] = await Promise.all([
      prisma.task.count({ where: { agentId: this.deps.agentId, status: { in: ["CREATED", "IN_PROGRESS"] } } }),
      prisma.opportunity.count({
        where: { agentId: this.deps.agentId, status: { in: ["DISCOVERED", "ANALYZED", "APPROVED"] } },
      }),
      prisma.approvalRequest.count({ where: { agentId: this.deps.agentId, status: "PENDING" } }),
      prisma.wallet.findFirst({ where: { agentId: this.deps.agentId, kind: "AGENT_OPERATING" } }),
    ]);

    let operatingWalletUsd = 0;
    if (operatingWallet) {
      try {
        const balance = await this.deps.registry.invoke<{ totalUsd: number }>(
          "wallet_balance",
          { address: operatingWallet.address },
          this.deps.toolContext,
        );
        operatingWalletUsd = round2(balance.totalUsd);
      } catch (error) {
        this.log(`balance read failed: ${(error as Error).message}`);
      }
    }

    const observation: Observation = {
      observedAt: new Date(),
      state: summary.state,
      paused: agent.paused,
      network: this.deps.network,
      treasuryUsd: summary.treasuryUsd,
      operatingWalletUsd,
      revenue30dUsd: summary.revenue30dUsd,
      expenses30dUsd: summary.expenses30dUsd,
      burnPerDayUsd: summary.burnPerDayUsd,
      runwayDays: summary.runwayDays,
      spentTodayUsd: summary.spentTodayUsd,
      openTasks,
      pendingOpportunities,
      pendingApprovals,
      milestone: summary.milestone,
    };

    await this.syncStateAndMilestone(observation);
    await snapshotTreasury(this.deps.agentId, summary, this.deps.policy.minimumReserveUsd);

    this.lastObservation = observation;
    return observation;
  }

  async analyze(observation: Observation): Promise<Analysis> {
    const opportunities = await this.topOpportunities();
    return this.deps.llm.run({
      task: "ANALYZE",
      systemPrompt: SYSTEM_PROMPT,
      schema: analysisSchema,
      allowedTools: this.deps.registry.describe(this.deps.toolContext).map((tool) => tool.name),
      payload: {
        observation: serialise(observation),
        opportunities,
        reserveUsd: this.deps.policy.minimumReserveUsd,
        policy: this.deps.policy,
      },
    });
  }

  async plan(analysis: Analysis): Promise<Plan> {
    const opportunities = await this.topOpportunities();
    return this.deps.llm.run({
      task: "PLAN",
      systemPrompt: SYSTEM_PROMPT,
      schema: planSchema,
      payload: {
        analysis,
        observation: this.lastObservation ? serialise(this.lastObservation) : null,
        opportunities,
        policy: this.deps.policy,
      },
    });
  }

  async propose(plan: Plan): Promise<ActionProposal[]> {
    const opportunities = await this.topOpportunities();
    const { proposals } = await this.deps.llm.run({
      task: "PROPOSE",
      systemPrompt: SYSTEM_PROMPT,
      schema: proposalsSchema,
      payload: {
        plan,
        observation: this.lastObservation ? serialise(this.lastObservation) : null,
        opportunities,
        policy: this.deps.policy,
        network: this.deps.network,
      },
    });

    // The network is runtime-controlled, never model-controlled.
    return proposals.map((proposal) => ({
      ...proposal,
      destination: proposal.destination ?? null,
      opportunityId: proposal.opportunityId ?? null,
      taskId: proposal.taskId ?? null,
      network: this.deps.network,
    }));
  }

  async execute(action: ActionProposal): Promise<ActionResult> {
    const parsed = actionProposalSchema.safeParse(action);
    if (!parsed.success) {
      return {
        proposal: action,
        proposalId: "",
        status: ProposalStatus.REJECTED,
        txHash: null,
        detail: `Malformed proposal: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
      };
    }
    const proposal = { ...parsed.data, network: this.deps.network };

    const record = await prisma.actionProposal.create({
      data: {
        agentId: this.deps.agentId,
        kind: proposal.kind,
        summary: proposal.summary,
        category: proposal.category,
        amountUsd: round2(proposal.amountUsd),
        currency: proposal.currency,
        destination: proposal.destination?.toLowerCase() ?? null,
        network: proposal.network,
        expectedOutcome: proposal.expectedOutcome,
        opportunityId: proposal.opportunityId,
        taskId: proposal.taskId,
        decisionId: this.decisionId,
        status: "PROPOSED",
      },
    });

    await recordEvent({
      agentId: this.deps.agentId,
      type: LedgerEventType.TRANSACTION_PROPOSED,
      summary: `Proposed ${proposal.kind}: ${proposal.summary}`,
      payload: { proposalId: record.id, amountUsd: round2(proposal.amountUsd), kind: proposal.kind },
    });

    const decision = await this.checkPolicy(proposal);
    await prisma.actionProposal.update({
      where: { id: record.id },
      data: { policyReasons: decision.reasons },
    });

    if (decision.outcome === "DENY") {
      await prisma.actionProposal.update({ where: { id: record.id }, data: { status: "REJECTED" } });
      await recordEvent({
        agentId: this.deps.agentId,
        type: LedgerEventType.TRANSACTION_REJECTED,
        summary: `Policy denied ${proposal.kind}: ${decision.reasons.join(", ")}`,
        payload: { proposalId: record.id, reasons: decision.reasons },
      });
      return {
        proposal,
        proposalId: record.id,
        status: ProposalStatus.REJECTED,
        txHash: null,
        detail: `Denied by policy: ${decision.reasons.join(", ")}`,
      };
    }

    if (decision.outcome === "REQUIRE_APPROVAL") {
      await prisma.actionProposal.update({ where: { id: record.id }, data: { status: "AWAITING_APPROVAL" } });
      await prisma.approvalRequest.create({
        data: {
          agentId: this.deps.agentId,
          proposalId: record.id,
          reason: decision.reasons.join(", ") || "Founder approval required",
        },
      });
      return {
        proposal,
        proposalId: record.id,
        status: ProposalStatus.AWAITING_APPROVAL,
        txHash: null,
        detail: `Awaiting founder approval: ${decision.reasons.join(", ")}`,
      };
    }

    return this.applyApproved(record.id, proposal);
  }

  async evaluate(result: ActionResult): Promise<Evaluation> {
    const successful = result.status === ProposalStatus.EXECUTED;
    const impact =
      result.proposal.kind === ActionKind.RECORD_REVENUE
        ? result.proposal.amountUsd
        : result.proposal.kind === ActionKind.PAY_EXPENSE
          ? -result.proposal.amountUsd
          : 0;

    const lesson = successful
      ? `${result.proposal.kind} succeeded: ${result.detail}`
      : `${result.proposal.kind} did not execute (${result.status}): ${result.detail}`;

    if (result.proposalId) {
      await prisma.agentMemory.create({
        data: {
          agentId: this.deps.agentId,
          kind: successful ? "LONG_TERM" : "SHORT_TERM",
          key: `${result.proposal.kind}:${result.status}`,
          content: lesson.slice(0, 500),
          weight: successful ? 1 : 0.5,
        },
      });
    }

    return { proposalId: result.proposalId, successful, financialImpactUsd: round2(impact), lesson };
  }

  /** One full pass of the loop, recording an auditable decision record. */
  async runCycle(): Promise<CycleReport> {
    const observation = await this.observe();
    const analysis = await this.analyze(observation);
    const plan = await this.plan(analysis);

    const decision = await prisma.agentDecision.create({
      data: {
        agentId: this.deps.agentId,
        objective: plan.objective,
        observation: summariseObservation(observation),
        decisionSummary: analysis.summary,
        proposedAction: plan.steps.join(" → ").slice(0, 500),
        expectedOutcome: plan.rationale,
      },
    });
    this.decisionId = decision.id;

    const proposals = observation.paused ? [] : await this.propose(plan);
    if (observation.paused) {
      this.log("agent is paused: observation and analysis only, no proposals executed");
    }

    const results: ActionResult[] = [];
    const evaluations: Evaluation[] = [];
    for (const proposal of proposals) {
      const result = await this.execute(proposal);
      results.push(result);
      evaluations.push(await this.evaluate(result));
    }

    await prisma.agentDecision.update({
      where: { id: decision.id },
      data: {
        actualOutcome:
          results.length === 0
            ? observation.paused
              ? "Paused: no actions taken"
              : "No actions proposed"
            : results.map((result) => `${result.proposal.kind}=${result.status}`).join(", "),
        financialImpactUsd: round2(
          evaluations.reduce((total, evaluation) => total + evaluation.financialImpactUsd, 0),
        ),
      },
    });

    this.decisionId = null;
    return { observation, analysis, plan, proposals, results, evaluations, decisionId: decision.id };
  }

  private async checkPolicy(proposal: ActionProposal): Promise<PolicyDecision> {
    const agent = await requireAgent();
    const summary = await getTreasurySummary(this.deps.agentId, this.deps.milestoneTargetUsd);
    return this.engine.evaluate(proposal, {
      state: summary.state,
      paused: agent.paused,
      treasuryUsd: summary.treasuryUsd,
      spentTodayUsd: summary.spentTodayUsd,
    });
  }

  private async applyApproved(proposalId: string, proposal: ActionProposal): Promise<ActionResult> {
    const record = await prisma.actionProposal.update({
      where: { id: proposalId },
      data: { status: "APPROVED" },
    });

    try {
      const outcome = await executeApprovedProposal(record, {
        agentId: this.deps.agentId,
        network: this.deps.network,
        prices: this.deps.prices,
        signer: this.deps.signer,
      });
      await prisma.actionProposal.update({
        where: { id: proposalId },
        data: { status: "EXECUTED", txHash: outcome.txHash },
      });
      return {
        proposal,
        proposalId,
        status: ProposalStatus.EXECUTED,
        txHash: outcome.txHash,
        detail: outcome.detail,
      };
    } catch (error) {
      const detail = error instanceof ExecutionError ? error.message : `Execution failed: ${(error as Error).message}`;
      await prisma.actionProposal.update({ where: { id: proposalId }, data: { status: "FAILED" } });
      await recordEvent({
        agentId: this.deps.agentId,
        type: LedgerEventType.TRANSACTION_REJECTED,
        summary: `Execution failed for ${proposal.kind}`,
        payload: { proposalId, detail },
      });
      return { proposal, proposalId, status: ProposalStatus.FAILED, txHash: null, detail };
    }
  }

  /** Executes a proposal a founder has approved, re-checking policy first. */
  async executeApprovedById(proposalId: string): Promise<ActionResult> {
    const record = await prisma.actionProposal.findUnique({ where: { id: proposalId } });
    if (!record) throw new Error(`Proposal ${proposalId} not found`);
    if (record.status !== "APPROVED" && record.status !== "AWAITING_APPROVAL") {
      throw new Error(`Proposal ${proposalId} is ${record.status}; only approved proposals can execute`);
    }

    const proposal: ActionProposal = {
      kind: record.kind as ActionKind,
      summary: record.summary,
      category: record.category,
      amountUsd: num(record.amountUsd),
      currency: record.currency as ActionProposal["currency"],
      destination: record.destination,
      network: record.network,
      opportunityId: record.opportunityId,
      taskId: record.taskId,
      expectedOutcome: record.expectedOutcome,
    };

    const decision = await this.checkPolicy(proposal);
    if (decision.outcome === "DENY") {
      await prisma.actionProposal.update({
        where: { id: proposalId },
        data: { status: "REJECTED", policyReasons: decision.reasons },
      });
      return {
        proposal,
        proposalId,
        status: ProposalStatus.REJECTED,
        txHash: null,
        detail: `Denied by policy at execution time: ${decision.reasons.join(", ")}`,
      };
    }

    return this.applyApproved(proposalId, proposal);
  }

  private async topOpportunities() {
    const opportunities = await prisma.opportunity.findMany({
      where: { agentId: this.deps.agentId, status: { in: ["DISCOVERED", "ANALYZED", "APPROVED"] } },
      orderBy: { score: "desc" },
      take: 5,
    });
    return opportunities.map((opportunity) => ({
      id: opportunity.id,
      title: opportunity.title,
      category: opportunity.category,
      estimatedRevenueUsd: num(opportunity.estimatedRevenueUsd),
      estimatedCostUsd: num(opportunity.estimatedCostUsd),
      estimatedProfitUsd: num(opportunity.estimatedProfitUsd),
      requiredCapitalUsd: num(opportunity.requiredCapitalUsd),
      riskScore: opportunity.riskScore,
      score: opportunity.score,
      timeEstimateDays: opportunity.timeEstimateDays,
    }));
  }

  private async syncStateAndMilestone(observation: Observation): Promise<void> {
    const agent = await requireAgent();
    if (agent.state !== observation.state) {
      await prisma.agent.update({ where: { id: this.deps.agentId }, data: { state: observation.state } });
    }

    const milestone = await prisma.milestone.findFirst({
      where: { agentId: this.deps.agentId, key: "MILESTONE_1M" },
    });
    if (!milestone) return;

    const reachedNow = observation.milestone.reached && !milestone.reachedAt;
    await prisma.milestone.update({
      where: { id: milestone.id },
      data: {
        currentUsd: observation.treasuryUsd,
        progressPct: observation.milestone.progressPct,
        reachedAt: reachedNow ? new Date() : milestone.reachedAt,
      },
    });

    if (reachedNow) {
      await recordEvent({
        agentId: this.deps.agentId,
        type: LedgerEventType.MILESTONE_REACHED,
        summary: `Milestone reached: $${observation.milestone.targetUsd.toLocaleString()} treasury`,
        payload: { treasuryUsd: observation.treasuryUsd },
      });
    }
  }
}

/**
 * Flattens an observation into the JSON shape reasoning providers consume.
 * Infinite runway is capped so the payload stays valid JSON for remote models.
 */
function serialise(observation: Observation): Record<string, unknown> {
  return {
    observedAt: observation.observedAt.toISOString(),
    state: observation.state,
    paused: observation.paused,
    network: observation.network,
    treasuryUsd: observation.treasuryUsd,
    operatingWalletUsd: observation.operatingWalletUsd,
    revenue30dUsd: observation.revenue30dUsd,
    expenses30dUsd: observation.expenses30dUsd,
    burnPerDayUsd: observation.burnPerDayUsd,
    runwayDays: Number.isFinite(observation.runwayDays) ? observation.runwayDays : MAX_REPORTED_RUNWAY_DAYS,
    spentTodayUsd: observation.spentTodayUsd,
    openTasks: observation.openTasks,
    pendingOpportunities: observation.pendingOpportunities,
    pendingApprovals: observation.pendingApprovals,
    milestoneProgressPct: observation.milestone.progressPct,
    milestoneTargetUsd: observation.milestone.targetUsd,
  };
}

function summariseObservation(observation: Observation): string {
  return [
    `state=${observation.state}`,
    `treasury=$${observation.treasuryUsd.toFixed(2)}`,
    `runway=${Number.isFinite(observation.runwayDays) ? `${observation.runwayDays.toFixed(1)}d` : "n/a"}`,
    `revenue30d=$${observation.revenue30dUsd.toFixed(2)}`,
    `expenses30d=$${observation.expenses30dUsd.toFixed(2)}`,
    `openTasks=${observation.openTasks}`,
    `opportunities=${observation.pendingOpportunities}`,
    `pendingApprovals=${observation.pendingApprovals}`,
  ].join(" ");
}
