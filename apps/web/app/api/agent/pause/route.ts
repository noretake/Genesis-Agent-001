import { NextResponse } from "next/server";
import { recordEvent, requireAgent, setPaused } from "@genesis/database";
import { LedgerEventType } from "@genesis/shared";
import { UnauthorisedError, assertFounder } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Emergency pause / resume. Founder-only. */
export async function POST(request: Request) {
  try {
    assertFounder(request);
    const body = (await request.json()) as { paused?: unknown };
    if (typeof body.paused !== "boolean") {
      return NextResponse.json({ error: "`paused` must be a boolean" }, { status: 400 });
    }

    const agent = await requireAgent();
    await setPaused(agent.id, body.paused);
    await recordEvent({
      agentId: agent.id,
      type: body.paused ? LedgerEventType.SYSTEM_PAUSED : LedgerEventType.SYSTEM_RESUMED,
      summary: body.paused ? "Founder paused the agent" : "Founder resumed the agent",
    });

    return NextResponse.json({ paused: body.paused });
  } catch (error) {
    if (error instanceof UnauthorisedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
