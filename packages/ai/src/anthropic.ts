import { LLMResponseError, parseJsonObject, type AgentLLM, type AgentLLMRequest } from "./llm.js";
import { buildUserMessage } from "./openai.js";

export interface AnthropicOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export class AnthropicLLM implements AgentLLM {
  readonly provider = "anthropic";
  readonly model: string;

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor({ apiKey, model, baseUrl, fetchImpl }: AnthropicOptions) {
    this.apiKey = apiKey;
    this.model = model ?? "claude-sonnet-4-5";
    this.baseUrl = baseUrl ?? "https://api.anthropic.com/v1";
    this.fetchImpl = fetchImpl ?? fetch;
  }

  async run<T>(request: AgentLLMRequest<T>): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}/messages`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 1024,
        temperature: 0.2,
        system: request.systemPrompt,
        messages: [{ role: "user", content: buildUserMessage(request) }],
      }),
    });

    if (!response.ok) {
      throw new LLMResponseError(this.provider, `HTTP ${response.status}`);
    }

    const body = (await response.json()) as { content?: Array<{ type: string; text?: string }> };
    const text = body.content?.find((block) => block.type === "text")?.text;
    if (!text) throw new LLMResponseError(this.provider, "empty completion");

    try {
      return request.schema.parse(parseJsonObject(text));
    } catch (error) {
      throw new LLMResponseError(this.provider, error instanceof Error ? error.message : "schema mismatch");
    }
  }
}
