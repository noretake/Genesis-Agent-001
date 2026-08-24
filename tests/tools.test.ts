import { describe, expect, it } from "vitest";
import { ToolRegistry, type AgentTool, type ToolContext } from "@genesis/tools";
import { AgentState, DEFAULT_POLICY, DEFAULT_PRICES } from "@genesis/shared";
import { z } from "zod";

const echo: AgentTool<{ value: string }, string> = {
  name: "echo",
  description: "Returns its input",
  schema: z.object({ value: z.string() }),
  permission: "READ",
  blockedWhenPaused: false,
  async execute(input) {
    return input.value;
  },
};

const spender: AgentTool<Record<string, never>, string> = {
  name: "spender",
  description: "Pretends to move money",
  schema: z.object({}),
  permission: "PROPOSE",
  blockedWhenPaused: true,
  async execute() {
    return "proposed";
  },
};

function context(overrides: Partial<ToolContext> = {}): ToolContext {
  return {
    agentId: "agent-1",
    network: "base-sepolia",
    state: AgentState.GENESIS,
    paused: false,
    policy: DEFAULT_POLICY,
    prices: DEFAULT_PRICES,
    milestoneTargetUsd: 1_000_000,
    agentAddress: "0x0000000000000000000000000000000000000001",
    treasuryAddress: null,
    ...overrides,
  };
}

describe("tool registry", () => {
  function registry() {
    const instance = new ToolRegistry();
    instance.register(echo);
    instance.register(spender);
    return instance;
  }

  it("rejects unknown tools", async () => {
    await expect(registry().invoke("shell_exec", {}, context())).rejects.toThrow(/Unknown tool/i);
  });

  it("validates tool input against its schema", async () => {
    await expect(registry().invoke("echo", { value: 42 }, context())).rejects.toThrow();
    await expect(registry().invoke("echo", { value: "ok" }, context())).resolves.toBe("ok");
  });

  it("blocks money-touching tools while paused", async () => {
    await expect(registry().invoke("spender", {}, context({ paused: true }))).rejects.toThrow(/paused/i);
    await expect(registry().invoke("echo", { value: "ok" }, context({ paused: true }))).resolves.toBe("ok");
  });

  it("only describes tools available in the current context", () => {
    const names = registry()
      .describe(context({ paused: true }))
      .map((tool) => tool.name);
    expect(names).toContain("echo");
    expect(names).not.toContain("spender");
  });
});
