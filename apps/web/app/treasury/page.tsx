import { explorerTxUrl } from "@genesis/blockchain";
import { formatUsd } from "@genesis/shared";
import { Badge, Card, Stat, Table } from "@/components/ui";
import { config, getAgentOrNull, getDashboardData, getTransactions } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

export default async function TreasuryPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;

  const { summary, policy } = await getDashboardData();
  const transactions = await getTransactions();

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Treasury" value={formatUsd(summary.treasuryUsd)} />
        <Stat label="Deposits" value={formatUsd(summary.depositsUsd)} />
        <Stat label="Revenue 30d" value={formatUsd(summary.revenue30dUsd)} tone="positive" />
        <Stat label="Expenses 30d" value={formatUsd(summary.expenses30dUsd)} tone="negative" />
        <Stat label="Burn / day" value={formatUsd(summary.burnPerDayUsd)} />
        <Stat
          label="Runway"
          value={Number.isFinite(summary.runwayDays) ? `${summary.runwayDays.toFixed(1)} d` : "∞"}
          tone={summary.runwayDays < 30 ? "warn" : "neutral"}
        />
        <Stat label="Spent today" value={formatUsd(summary.spentTodayUsd)} hint={`Limit ${formatUsd(policy.maxDailySpendUsd)}`} />
        <Stat label="Minimum reserve" value={formatUsd(policy.minimumReserveUsd)} />
      </div>

      <Card title="Active policy" description="Deterministic limits applied to every proposed action.">
        <Table
          head={["Rule", "Value"]}
          empty="No policy configured."
          rows={[
            ["Max transaction", formatUsd(policy.maxTransactionUsd)],
            ["Max daily spend", formatUsd(policy.maxDailySpendUsd)],
            ["Minimum reserve", formatUsd(policy.minimumReserveUsd)],
            ["Requires approval above", formatUsd(policy.requireApprovalAboveUsd)],
            ["Allowed networks", policy.allowedNetworks.join(", ")],
            ["Allowed assets", policy.allowedAssets.join(", ")],
            [
              "Allowed destinations",
              policy.allowedDestinations.length > 0
                ? policy.allowedDestinations.join(", ")
                : "none — outbound transfers are blocked",
            ],
          ].map(([rule, value]) => [
            <span key="rule" className="text-slate-400">
              {rule}
            </span>,
            <span key="value" className="font-mono text-xs">
              {value}
            </span>,
          ])}
        />
      </Card>

      <Card title="Transactions">
        <Table
          head={["When", "Type", "Category", "Amount", "USD", "Status", "Tx"]}
          empty="No transactions recorded."
          rows={transactions.map((transaction) => [
            <span key="when" className="font-mono text-xs text-slate-500">
              {transaction.createdAt.toISOString().slice(0, 19).replace("T", " ")}
            </span>,
            <Badge
              key="type"
              tone={transaction.type === "REVENUE" || transaction.type === "DEPOSIT" ? "positive" : "negative"}
            >
              {transaction.type}
            </Badge>,
            transaction.category,
            <span key="amount" className="font-mono text-xs">
              {Number(transaction.amount).toFixed(4)} {transaction.currency}
            </span>,
            <span key="usd" className="font-mono text-xs">
              {formatUsd(Number(transaction.amountUsd))}
            </span>,
            <Badge key="status">{transaction.status}</Badge>,
            transaction.txHash ? (
              <a
                key="tx"
                href={explorerTxUrl(config.network, transaction.txHash)}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-accent hover:underline"
              >
                view
              </a>
            ) : (
              <span key="tx" className="text-xs text-slate-600">
                off-chain
              </span>
            ),
          ])}
        />
      </Card>
    </div>
  );
}
