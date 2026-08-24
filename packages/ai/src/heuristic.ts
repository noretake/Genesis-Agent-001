import { z } from "zod";
import { ActionKind } from "@genesis/shared";
import type { AgentLLM, AgentLLMRequest } from "./llm.js";

const observationSchema = z.object({
  state: z.string(),
  treasuryUsd: z.number(),
  runwayDays: z.number(),
  revenue30dUsd: z.number(),
  expenses30dUsd: z.number(),
  spentTodayUsd: z.number(),
  openTasks: z.number(),
  pendingOpportunities: z.number(),
  milestoneProgressPct: z.number(),
  network: z.string(),
});

const opportunitySchema = z.object({
  id: z.string(),
  title: z.string(),
  score: z.number(),
  estimatedRevenueUsd: z.number(),
  estimatedCostUsd: z.number(),
  estimatedProfitUsd: z.number(),
  riskScore: z.number(),
  category: z.string(),
});

const payloadSchema = z.object({
  observation: observationSchema,
  opportunities: z.array(opportunitySchema).default([]),
  reserveUsd: z.number().default(0),
});

/**
 * Deterministic, offline reasoning provider. It is the default so the agent
 * runs (and is testable) without any AI credentials, and it doubles as the
 * fallback when a remote provider misbehaves.
 */
export class HeuristicLLM implements AgentLLM {
  readonly provider = "heuristic";
  readonly model = null;

  async run<T>(request: AgentLLMRequest<T>): Promise<T> {
    const { observation, opportunities, reserveUsd } = payloadSchema.parse(request.payload);
    const profitable = observation.revenue30dUsd > observation.expenses30dUsd;
    const shortRunway = observation.runwayDays < 30;
    const best = [...opportunities].sort((a, b) => b.score - a.score)[0];

    if (request.task === "ANALYZE") {
      const concerns: string[] = [];
      if (shortRunway) concerns.push(`Runway is ${observation.runwayDays.toFixed(1)} days`);
      if (!profitable) concerns.push("30-day expenses exceed 30-day revenue");
      if (observation.treasuryUsd < reserveUsd) concerns.push("Treasury is below the reserve floor");
      if (opportunities.length === 0) concerns.push("No scored revenue opportunities available");

      const strengths: string[] = [];
      if (profitable) strengths.push("Operating at a 30-day surplus");
      if (observation.runwayDays >= 90) strengths.push("Runway exceeds 90 days");
      if (best) strengths.push(`Top opportunity "${best.title}" scores ${best.score.toFixed(0)}/100`);

      const healthScore = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            40 +
              (profitable ? 25 : -20) +
              Math.min(25, observation.runwayDays / 4) +
              (opportunities.length > 0 ? 10 : -10),
          ),
        ),
      );

      return request.schema.parse({
        summary: `State ${observation.state}: treasury $${observation.treasuryUsd.toFixed(2)}, runway ${
          Number.isFinite(observation.runwayDays) ? observation.runwayDays.toFixed(1) : "∞"
        } days, ${opportunities.length} scored opportunities.`,
        concerns,
        strengths,
        healthScore,
      });
    }

    if (request.task === "PLAN") {
      const steps = shortRunway
        ? [
            "Freeze non-essential spending",
            best ? `Pursue "${best.title}" to raise revenue` : "Discover new revenue opportunities",
            "Re-evaluate runway after the next revenue event",
          ]
        : [
            best ? `Convert "${best.title}" into a task` : "Discover new revenue opportunities",
            "Keep expenses inside the daily limit",
            "Record every economic outcome for learning",
          ];

      return request.schema.parse({
        objective: shortRunway
          ? "Restore runway above 30 days through productive work"
          : "Grow sustainable revenue while preserving reserves",
        steps,
        rationale: shortRunway
          ? "Short runway makes revenue generation the binding constraint; spending is deferred."
          : "Reserves are healthy, so capital is directed at the highest-scoring productive opportunity.",
      });
    }

    // PROPOSE
    if (!best) {
      return request.schema.parse({
        proposals: [
          {
            kind: ActionKind.NO_OP,
            summary: "No scored opportunity available; hold position and continue observing",
            category: "operations",
            amountUsd: 0,
            currency: "USD",
            destination: null,
            network: observation.network,
            opportunityId: null,
            taskId: null,
            expectedOutcome: "No treasury change; next cycle re-evaluates opportunities",
          },
        ],
      });
    }

    return request.schema.parse({
      proposals: [
        {
          kind: ActionKind.PURSUE_OPPORTUNITY,
          summary: `Pursue "${best.title}" (score ${best.score.toFixed(0)}, est. profit $${best.estimatedProfitUsd.toFixed(2)})`,
          category: best.category,
          amountUsd: best.estimatedCostUsd,
          currency: "USDC",
          destination: null,
          network: observation.network,
          opportunityId: best.id,
          taskId: null,
          expectedOutcome: `Revenue of about $${best.estimatedRevenueUsd.toFixed(2)} on completion`,
        },
      ],
    });
  }
}
