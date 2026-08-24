import { NextResponse } from "next/server";
import { prisma, recordEvent, requireAgent } from "@genesis/database";
import { bootstrapRuntime } from "@genesis/runtime";
import { LedgerEventType } from "@genesis/shared";
import { UnauthorisedError, assertFounder } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Founder decision on a queued proposal. Approval triggers a fresh policy check. */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    assertFounder(request);
    const body = (await request.json()) as { decision?: unknown; note?: unknown };
    if (body.decision !== "approve" && body.decision !== "reject") {
      return NextResponse.json({ error: "`decision` must be \"approve\" or \"reject\"" }, { status: 400 });
    }
    const note = typeof body.note === "string" ? body.note.slice(0, 280) : null;

    const agent = await requireAgent();
    const approval = await prisma.approvalRequest.findUnique({
      where: { id: params.id },
      include: { proposal: true },
    });
    if (!approval || approval.agentId !== agent.id) {
      return NextResponse.json({ error: "Approval request not found" }, { status: 404 });
    }
    if (approval.status !== "PENDING") {
      return NextResponse.json({ error: `Approval already ${approval.status}` }, { status: 409 });
    }

    if (body.decision === "reject") {
      await prisma.approvalRequest.update({
        where: { id: approval.id },
        data: { status: "REJECTED", decidedAt: new Date(), decidedBy: "FOUNDER", note },
      });
      await prisma.actionProposal.update({ where: { id: approval.proposalId }, data: { status: "REJECTED" } });
      await recordEvent({
        agentId: agent.id,
        type: LedgerEventType.TRANSACTION_REJECTED,
        summary: `Founder rejected: ${approval.proposal.summary}`,
        payload: { proposalId: approval.proposalId, note },
      });
      return NextResponse.json({ status: "REJECTED" });
    }

    await prisma.approvalRequest.update({
      where: { id: approval.id },
      data: { status: "APPROVED", decidedAt: new Date(), decidedBy: "FOUNDER", note },
    });
    await recordEvent({
      agentId: agent.id,
      type: LedgerEventType.TRANSACTION_APPROVED,
      summary: `Founder approved: ${approval.proposal.summary}`,
      payload: { proposalId: approval.proposalId, note },
    });

    const { runtime } = await bootstrapRuntime();
    const result = await runtime.executeApprovedById(approval.proposalId);
    return NextResponse.json({ status: result.status, detail: result.detail, txHash: result.txHash });
  } catch (error) {
    if (error instanceof UnauthorisedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
