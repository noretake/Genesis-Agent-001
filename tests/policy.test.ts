import { describe, expect, it } from "vitest";
import { PolicyEngine, type PolicyContext } from "@genesis/policy";
import { ActionKind, AgentState, DEFAULT_POLICY, type ActionProposal, type PolicyConfig } from "@genesis/shared";

const POLICY: PolicyConfig = {
  ...DEFAULT_POLICY,
  allowedDestinations: ["0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"],
};

const CONTEXT: PolicyContext = {
  state: AgentState.SURVIVAL,
  paused: false,
  treasuryUsd: 5_000,
  spentTodayUsd: 0,
};

function proposal(overrides: Partial<ActionProposal> = {}): ActionProposal {
  return {
    kind: ActionKind.PAY_EXPENSE,
    summary: "Pay hosting invoice",
    category: "infrastructure",
    amountUsd: 10,
    currency: "USDC",
    destination: "0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    network: "base-sepolia",
    opportunityId: null,
    taskId: null,
    expectedOutcome: "Dashboard stays online",
    ...overrides,
  };
}

describe("policy engine", () => {
  const engine = new PolicyEngine(POLICY);

  it("allows a small allowlisted expense", () => {
    expect(engine.evaluate(proposal(), CONTEXT).outcome).toBe("ALLOW");
  });

  it("escalates spending above the autonomous limit", () => {
    const decision = engine.evaluate(proposal({ amountUsd: 30 }), CONTEXT);
    expect(decision.outcome).toBe("REQUIRE_APPROVAL");
    expect(decision.reasons).toContain("ABOVE_AUTONOMOUS_LIMIT");
  });

  it("denies everything while paused", () => {
    const decision = engine.evaluate(proposal(), { ...CONTEXT, paused: true });
    expect(decision).toEqual({ outcome: "DENY", reasons: ["SYSTEM_PAUSED"] });
  });

  it("denies non-allowlisted networks", () => {
    expect(engine.evaluate(proposal({ network: "base" }), CONTEXT).reasons).toContain("NETWORK_NOT_ALLOWED");
  });

  it("enforces per-transaction, daily and reserve limits", () => {
    expect(engine.evaluate(proposal({ amountUsd: 51 }), CONTEXT).reasons).toContain("EXCEEDS_MAX_TRANSACTION");
    expect(engine.evaluate(proposal({ amountUsd: 20 }), { ...CONTEXT, spentTodayUsd: 95 }).reasons).toContain(
      "EXCEEDS_DAILY_LIMIT",
    );
    expect(engine.evaluate(proposal({ amountUsd: 20 }), { ...CONTEXT, treasuryUsd: 110 }).reasons).toContain(
      "BREACHES_MINIMUM_RESERVE",
    );
  });

  it("blocks outbound value to unknown destinations", () => {
    expect(engine.evaluate(proposal({ destination: null }), CONTEXT).reasons).toContain("DESTINATION_REQUIRED");
    expect(
      engine.evaluate(proposal({ destination: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" }), CONTEXT).reasons,
    ).toContain("DESTINATION_NOT_ALLOWLISTED");
  });

  it("fails closed when no destination allowlist is configured", () => {
    const strict = new PolicyEngine(DEFAULT_POLICY);
    expect(strict.evaluate(proposal(), CONTEXT).reasons).toContain("NO_DESTINATION_ALLOWLIST_CONFIGURED");
  });

  it("denies malformed proposals", () => {
    const malformed = { ...proposal(), amountUsd: -1 } as ActionProposal;
    expect(engine.evaluate(malformed, CONTEXT).reasons).toContain("MALFORMED_PROPOSAL");
  });

  it("applies capital limits to opportunity pursuit but not a destination check", () => {
    const pursue = proposal({ kind: ActionKind.PURSUE_OPPORTUNITY, destination: null, amountUsd: 10 });
    expect(engine.evaluate(pursue, CONTEXT).outcome).toBe("ALLOW");
    expect(engine.evaluate({ ...pursue, amountUsd: 500 }, CONTEXT).reasons).toContain("EXCEEDS_MAX_TRANSACTION");
  });

  it("treats non-financial actions as always permitted", () => {
    const noop = proposal({ kind: ActionKind.NO_OP, amountUsd: 0, destination: null, currency: "USD" });
    expect(engine.evaluate(noop, CONTEXT).outcome).toBe("ALLOW");
    const createTask = proposal({ kind: ActionKind.CREATE_TASK, amountUsd: 0, destination: null });
    expect(engine.evaluate(createTask, CONTEXT).outcome).toBe("ALLOW");
  });
});
