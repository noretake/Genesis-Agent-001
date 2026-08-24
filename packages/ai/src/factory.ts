import { AnthropicLLM } from "./anthropic.js";
import { HeuristicLLM } from "./heuristic.js";
import type { AgentLLM, AgentLLMRequest } from "./llm.js";
import { OpenAILLM } from "./openai.js";

/**
 * Wraps a remote provider so an unusable response degrades to the deterministic
 * provider instead of stalling the agent loop.
 */
export class FallbackLLM implements AgentLLM {
  readonly provider: string;
  readonly model: string | null;

  constructor(
    private readonly primary: AgentLLM,
    private readonly fallback: AgentLLM = new HeuristicLLM(),
    private readonly onFallback?: (error: unknown) => void,
  ) {
    this.provider = primary.provider;
    this.model = primary.model;
  }

  async run<T>(request: AgentLLMRequest<T>): Promise<T> {
    try {
      return await this.primary.run(request);
    } catch (error) {
      this.onFallback?.(error);
      return this.fallback.run(request);
    }
  }
}

export interface LLMFactoryOptions {
  provider?: string;
  model?: string | null;
  apiKey?: string;
  onFallback?: (error: unknown) => void;
}

export function createAgentLLM({
  provider = process.env.AI_PROVIDER ?? "heuristic",
  model = process.env.AI_MODEL ?? null,
  apiKey = process.env.AI_API_KEY,
  onFallback,
}: LLMFactoryOptions = {}): AgentLLM {
  const normalised = provider.toLowerCase();

  if (normalised === "openai" && apiKey) {
    return new FallbackLLM(new OpenAILLM({ apiKey, model: model ?? undefined }), new HeuristicLLM(), onFallback);
  }
  if (normalised === "anthropic" && apiKey) {
    return new FallbackLLM(new AnthropicLLM({ apiKey, model: model ?? undefined }), new HeuristicLLM(), onFallback);
  }

  return new HeuristicLLM();
}
