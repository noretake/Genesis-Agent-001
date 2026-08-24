import { z } from "zod";
import { actionProposalSchema } from "@genesis/shared";

export const analysisSchema = z.object({
  summary: z.string().min(1).max(500),
  concerns: z.array(z.string().max(200)).max(10),
  strengths: z.array(z.string().max(200)).max(10),
  healthScore: z.number().min(0).max(100),
});

export const planSchema = z.object({
  objective: z.string().min(1).max(300),
  steps: z.array(z.string().max(200)).min(1).max(8),
  rationale: z.string().min(1).max(500),
});

/** At most three proposals per cycle keeps the audit trail reviewable. */
export const proposalsSchema = z.object({
  proposals: z.array(actionProposalSchema).max(3),
});
