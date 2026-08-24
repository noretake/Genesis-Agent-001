import type { z } from "zod";

export type AgentTaskName = "ANALYZE" | "PLAN" | "PROPOSE";

export interface AgentLLMRequest<T> {
  task: AgentTaskName;
  systemPrompt: string;
  /** Structured, non-secret context. Never include keys, env vars or raw secrets. */
  payload: Record<string, unknown>;
  schema: z.ZodType<T>;
  /** Tool names the agent is currently allowed to use, for prompt context only. */
  allowedTools?: string[];
}

/**
 * Provider-agnostic reasoning interface. All providers must return data that
 * validates against the caller's schema; anything else is an error, so no
 * free-form model output ever reaches the execution path.
 */
export interface AgentLLM {
  readonly provider: string;
  readonly model: string | null;
  run<T>(request: AgentLLMRequest<T>): Promise<T>;
}

export class LLMResponseError extends Error {
  constructor(provider: string, detail: string) {
    super(`${provider} returned an unusable response: ${detail}`);
    this.name = "LLMResponseError";
  }
}

/** Extracts the first JSON object from a model response. */
export function parseJsonObject(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new SyntaxError("no JSON object found in response");
  }
  return JSON.parse(trimmed.slice(start, end + 1));
}
