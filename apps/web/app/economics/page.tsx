import { formatUsd } from "@genesis/shared";
import { Card, Stat } from "@/components/ui";
import { CashflowChart, NetWorthChart } from "@/components/economics-chart";
import { getAgentOrNull, getDailySeries, getDashboardData } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

export default async function EconomicsPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;

  const { summary } = await getDashboardData();
  const series = await getDailySeries(30);
  const margin = summary.revenueTotalUsd > 0 ? (summary.netUsd / summary.revenueTotalUsd) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Revenue 30d" value={formatUsd(summary.revenue30dUsd)} tone="positive" />
        <Stat label="Expenses 30d" value={formatUsd(summary.expenses30dUsd)} tone="negative" />
        <Stat label="Net margin" value={`${margin.toFixed(1)}%`} tone={margin >= 0 ? "positive" : "negative"} />
        <Stat
          label="Milestone progress"
          value={`${summary.milestone.progressPct.toFixed(4)}%`}
          hint={`Target ${formatUsd(summary.milestone.targetUsd)}`}
        />
      </div>

      <Card title="Daily revenue vs expenses" description="Last 30 days, USD.">
        <CashflowChart data={series} />
      </Card>

      <Card title="Cumulative net" description="Running total of revenue minus expenses.">
        <NetWorthChart data={series} />
      </Card>
    </div>
  );
}
