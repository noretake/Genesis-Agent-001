import { formatUsd } from "@genesis/shared";
import { ApprovalActions } from "@/components/approval-actions";
import { Badge, Card, Table } from "@/components/ui";
import { getAgentOrNull, getDashboardData } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

const PROPOSAL_TONES: Record<string, "positive" | "negative" | "warn" | "neutral"> = {
  EXECUTED: "positive",
  REJECTED: "negative",
  FAILED: "negative",
  AWAITING_APPROVAL: "warn",
};

export default async function AuditPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;
  const { proposals, approvals } = await getDashboardData();
  const pending = approvals.filter((approval) => approval.status === "PENDING");

  return (
    <div className="space-y-6">
      <Card title="Pending approvals" description="Actions the policy engine escalated to the founder.">
        <Table
          head={["Proposal", "Amount", "Destination", "Reason", "Decide"]}
          empty="Nothing awaiting approval."
          rows={pending.map((approval) => [
            <span key="p" className="text-slate-200">
              {approval.proposal.summary}
              <span className="mt-1 block text-xs text-slate-500">{approval.proposal.kind}</span>
            </span>,
            <span key="a" className="font-mono text-xs">
              {formatUsd(Number(approval.proposal.amountUsd))}
            </span>,
            <span key="d" className="font-mono text-xs">
              {approval.proposal.destination ?? "—"}
            </span>,
            <span key="r" className="text-xs text-slate-400">
              {approval.reason}
            </span>,
            <ApprovalActions key="decide" approvalId={approval.id} />,
          ])}
        />
      </Card>

      <Card title="All proposals" description="Every action the agent proposed and what the policy engine decided.">
        <Table
          head={["When", "Kind", "Summary", "Amount", "Status", "Policy reasons"]}
          empty="No proposals yet."
          rows={proposals.map((proposal) => [
            <span key="when" className="font-mono text-xs text-slate-500">
              {proposal.createdAt.toISOString().slice(0, 19).replace("T", " ")}
            </span>,
            <Badge key="kind">{proposal.kind}</Badge>,
            <span key="summary" className="block max-w-sm">
              {proposal.summary}
            </span>,
            <span key="amount" className="font-mono text-xs">
              {formatUsd(Number(proposal.amountUsd))}
            </span>,
            <Badge key="status" tone={PROPOSAL_TONES[proposal.status] ?? "neutral"}>
              {proposal.status}
            </Badge>,
            <span key="reasons" className="font-mono text-xs text-slate-500">
              {Array.isArray(proposal.policyReasons) ? proposal.policyReasons.join(", ") : "—"}
            </span>,
          ])}
        />
      </Card>
    </div>
  );
}
