import { NextResponse } from "next/server";
import { bootstrapRuntime } from "@genesis/runtime";
import { UnauthorisedError, assertFounder } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Runs a single agent loop iteration. Founder-gated to prevent public triggering. */
export async function POST(request: Request) {
  try {
    assertFounder(request);
    const { runtime } = await bootstrapRuntime();
    const cycle = await runtime.runCycle();
    return NextResponse.json({
      state: cycle.observation.state,
      treasuryUsd: cycle.observation.treasuryUsd,
      analysis: cycle.analysis,
      plan: cycle.plan,
      results: cycle.results.map((result) => ({
        kind: result.proposal.kind,
        status: result.status,
        detail: result.detail,
        txHash: result.txHash,
      })),
    });
  } catch (error) {
    if (error instanceof UnauthorisedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
