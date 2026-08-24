import { explorerAddressUrl } from "@genesis/blockchain";
import { AGENT_SLUG, formatUsd, shortAddress } from "@genesis/shared";
import { Badge, Card, Progress, Stat, Table } from "@/components/ui";
import { FounderControls } from "@/components/founder-controls";
import { config, getAgentOrNull, getDashboardData, getWalletBalances } from "@/lib/data";
import { NotInitialised } from "./not-initialised";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;

  const { agent, summary, events, approvals } = await getDashboardData();
  const balances = await getWalletBalances();
  const pendingApprovals = approvals.filter((approval) => approval.status === "PENDING");

  return (
    <div className="space-y-6">
      <Card title="Identity">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Agent</p>
            <p className="mt-1 font-mono text-sm text-slate-200">{AGENT_SLUG}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">State</p>
            <p className="mt-1">
              <Badge tone="accent">{agent.state}</Badge>
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Network</p>
            <p className="mt-1 font-mono text-sm text-slate-200">{config.network}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Operations</p>
            <p className="mt-1">
              {agent.paused ? <Badge tone="negative">PAUSED</Badge> : <Badge tone="positive">ACTIVE</Badge>}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm text-slate-400">{agent.mission}</p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Treasury" value={formatUsd(summary.treasuryUsd)} hint="Recorded on-ledger value" />
        <Stat label="Revenue (all time)" value={formatUsd(summary.revenueTotalUsd)} tone="positive" />
        <Stat label="Expenses (all time)" value={formatUsd(summary.expenseTotalUsd)} tone="negative" />
        <Stat
          label="Net"
          value={formatUsd(summary.netUsd)}
          tone={summary.netUsd >= 0 ? "positive" : "negative"}
          hint={`Burn ${formatUsd(summary.burnPerDayUsd)}/day`}
        />
      </div>

      <Card title="$1M milestone" description="Reaching the target unlocks eligibility for child agents — not authority.">
        <div className="flex items-center justify-between text-sm">
          <span className="font-mono text-slate-200">{formatUsd(summary.treasuryUsd)}</span>
          <span className="font-mono text-slate-500">{formatUsd(summary.milestone.targetUsd)}</span>
        </div>
        <div className="mt-2">
          <Progress pct={summary.milestone.progressPct} />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {summary.milestone.progressPct.toFixed(4)}% complete ·{" "}
          {Number.isFinite(summary.runwayDays) ? `${summary.runwayDays.toFixed(1)} days runway` : "no burn recorded"}
        </p>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Wallets" className="lg:col-span-2">
          <Table
            head={["Kind", "Address", "ETH", "USDC", "USD"]}
            empty="No wallets registered."
            rows={balances.map(({ wallet, balance }) => {
              const amount = (asset: "ETH" | "USDC") =>
                balance.assets.find((entry) => entry.asset === asset)?.amount ?? 0;
              return [
              <span key="kind" className="font-mono text-xs">
                {wallet.kind}
                {wallet.contract ? " (contract)" : ""}
              </span>,
              <a
                key="addr"
                href={explorerAddressUrl(config.network, wallet.address)}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-accent hover:underline"
              >
                {shortAddress(wallet.address)}
              </a>,
              <span key="eth" className="font-mono text-xs">
                {amount("ETH").toFixed(5)}
              </span>,
              <span key="usdc" className="font-mono text-xs">
                {amount("USDC").toFixed(2)}
              </span>,
              <span key="usd" className="font-mono text-xs">
                {balance.error ? "rpc error" : formatUsd(balance.totalUsd)}
              </span>,
              ];
            })}
          />
        </Card>

        <Card title="Founder controls" description="Token-gated. Nothing here is public.">
          <FounderControls paused={agent.paused} />
          <p className="mt-4 text-xs text-slate-500">
            {pendingApprovals.length} proposal{pendingApprovals.length === 1 ? "" : "s"} awaiting approval
          </p>
        </Card>
      </div>

      <Card title="Recent activity">
        <Table
          head={["When", "Event", "Summary"]}
          empty="No activity recorded yet. Run an agent cycle to begin."
          rows={events.slice(0, 10).map((event) => [
            <span key="when" className="font-mono text-xs text-slate-500">
              {event.createdAt.toISOString().replace("T", " ").slice(0, 19)}
            </span>,
            <Badge key="type">{event.type}</Badge>,
            <span key="summary">{event.summary}</span>,
          ])}
        />
      </Card>
    </div>
  );
}
