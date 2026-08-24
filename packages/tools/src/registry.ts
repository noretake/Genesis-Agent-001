import type { z } from "zod";
import { AgentState } from "@genesis/shared";
import type { ToolContext } from "./context.js";

export type ToolPermission = "READ" | "WRITE" | "PROPOSE";

export interface AgentTool<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  schema: z.ZodType<TInput>;
  permission: ToolPermission;
  /** States in which the tool is exposed. Omit to allow all states. */
  allowedStates?: AgentState[];
  /** Tools that move value are blocked while the system is paused. */
  blockedWhenPaused?: boolean;
  execute(input: TInput, context: ToolContext): Promise<TOutput>;
}

export class ToolDeniedError extends Error {
  constructor(name: string, reason: string) {
    super(`Tool "${name}" denied: ${reason}`);
    this.name = "ToolDeniedError";
  }
}

/**
 * Tools are the only way the reasoning layer can touch the system. There is no
 * shell, no eval and no schema access — anything not registered here is
 * unreachable.
 */
export class ToolRegistry {
  private readonly tools = new Map<string, AgentTool<never, unknown>>();

  register<TInput, TOutput>(tool: AgentTool<TInput, TOutput>): this {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" already registered`);
    }
    this.tools.set(tool.name, tool as unknown as AgentTool<never, unknown>);
    return this;
  }

  /** Tools visible to the reasoning layer in the agent's current state. */
  available(context: ToolContext): AgentTool<never, unknown>[] {
    return [...this.tools.values()].filter((tool) => {
      if (tool.blockedWhenPaused && context.paused) return false;
      if (!tool.allowedStates) return true;
      return tool.allowedStates.includes(context.state);
    });
  }

  describe(context: ToolContext): Array<{ name: string; description: string; permission: ToolPermission }> {
    return this.available(context).map(({ name, description, permission }) => ({ name, description, permission }));
  }

  async invoke<TOutput = unknown>(name: string, rawInput: unknown, context: ToolContext): Promise<TOutput> {
    const tool = this.tools.get(name);
    if (!tool) throw new ToolDeniedError(name, "unknown tool");
    if (!this.available(context).some((candidate) => candidate.name === name)) {
      throw new ToolDeniedError(name, `not permitted in state ${context.state}${context.paused ? " (paused)" : ""}`);
    }

    const parsed = tool.schema.safeParse(rawInput);
    if (!parsed.success) {
      throw new ToolDeniedError(name, `invalid input: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
    }

    return tool.execute(parsed.data as never, context) as Promise<TOutput>;
  }
}
