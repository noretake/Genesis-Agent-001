import { formatUsd } from "@genesis/shared";
import { Badge, Card, Table } from "@/components/ui";
import { getAgentOrNull, getDashboardData } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

export default async function OpportunitiesPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;
  const { opportunities } = await getDashboardData();

  return (
    <Card
      title="Opportunities"
      description="Productive work only — bounties, services, data and automation. No speculative trading."
    >
      <Table
        head={["Score", "Title", "Category", "Revenue", "Cost", "Profit", "Capital", "Risk", "Days", "Status"]}
        empty="No opportunities discovered yet."
        rows={opportunities.map((opportunity) => [
          <span key="score" className="font-mono text-xs text-accent">
            {opportunity.score.toFixed(1)}
          </span>,
          <span key="title" className="text-slate-200">
            {opportunity.title}
            <span className="mt-1 block max-w-md text-xs text-slate-500">{opportunity.description}</span>
          </span>,
          opportunity.category,
          formatUsd(Number(opportunity.estimatedRevenueUsd)),
          formatUsd(Number(opportunity.estimatedCostUsd)),
          formatUsd(Number(opportunity.estimatedProfitUsd)),
          formatUsd(Number(opportunity.requiredCapitalUsd)),
          <span key="risk" className="font-mono text-xs">
            {opportunity.riskScore}/100
          </span>,
          opportunity.timeEstimateDays.toFixed(1),
          <Badge key="status" tone={opportunity.status === "COMPLETED" ? "positive" : "neutral"}>
            {opportunity.status}
          </Badge>,
        ])}
      />
    </Card>
  );
}
