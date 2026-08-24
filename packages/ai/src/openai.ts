import { LLMResponseError, parseJsonObject, type AgentLLM, type AgentLLMRequest } from "./llm.js";

export interface OpenAIOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export class OpenAILLM implements AgentLLM {
  readonly provider = "openai";
  readonly model: string;

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor({ apiKey, model, baseUrl, fetchImpl }: OpenAIOptions) {
    this.apiKey = apiKey;
    this.model = model ?? "gpt-4o-mini";
    this.baseUrl = baseUrl ?? "https://api.openai.com/v1";
    this.fetchImpl = fetchImpl ?? fetch;
  }

  async run<T>(request: AgentLLMRequest<T>): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: request.systemPrompt },
          { role: "user", content: buildUserMessage(request) },
        ],
      }),
    });

    if (!response.ok) {
      throw new LLMResponseError(this.provider, `HTTP ${response.status}`);
    }

    const body = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = body.choices?.[0]?.message?.content;
    if (!content) throw new LLMResponseError(this.provider, "empty completion");

    try {
      return request.schema.parse(parseJsonObject(content));
    } catch (error) {
      throw new LLMResponseError(this.provider, error instanceof Error ? error.message : "schema mismatch");
    }
  }
}

export function buildUserMessage<T>(request: AgentLLMRequest<T>): string {
  return [
    `Task: ${request.task}`,
    request.allowedTools?.length ? `Available tools: ${request.allowedTools.join(", ")}` : null,
    "Context:",
    JSON.stringify(request.payload, null, 2),
    "Return a single JSON object only.",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}
