import { explorerAddressUrl } from "@genesis/blockchain";
import { formatUsd, shortAddress } from "@genesis/shared";
import { Badge, Card, Empty, Table } from "@/components/ui";
import { config, getAgentOrNull, getDashboardData } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

function addressCell(address: string | null) {
  if (!address) return <span className="text-xs text-slate-600">not deployed</span>;
  return (
    <a
      href={explorerAddressUrl(config.network, address)}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-xs text-accent hover:underline"
    >
      {shortAddress(address)}
    </a>
  );
}

export default async function TrustPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;
  const { agent } = await getDashboardData();
  const trust = agent.trust;

  return (
    <div className="space-y-6">
      <Card title="Trust relationship" description="Who created this agent and which contracts constrain it.">
        {trust ? (
          <Table
            head={["Field", "Value"]}
            empty=""
            rows={[
              ["Founder", <span key="f" className="font-mono text-xs">{trust.founder.label}</span>],
              ["Founder wallet", addressCell(trust.founder.walletAddress)],
              ["Trust contract", addressCell(trust.trustAddress)],
              ["Treasury contract", addressCell(trust.treasuryAddress)],
              ["Policy contract", addressCell(trust.policyAddress)],
              ["Milestone target", <span key="m" className="font-mono text-xs">{formatUsd(Number(trust.milestoneTargetUsd))}</span>],
              [
                "Status",
                <Badge key="s" tone={trust.active ? "positive" : "negative"}>
                  {trust.active ? "ACTIVE" : "REVOKED"}
                </Badge>,
              ],
              ["Established", <span key="c" className="font-mono text-xs">{trust.createdAt.toISOString().slice(0, 10)}</span>],
            ].map(([label, value]) => [
              <span key="label" className="text-slate-400">
                {label}
              </span>,
              value,
            ])}
          />
        ) : (
          <Empty>No trust record. Seed the database with a founder address to establish one.</Empty>
        )}
      </Card>

      <Card title="Agent hierarchy" description="Child agents are modelled but cannot be created in V0.1.">
        <Table
          head={["Agent", "Role", "State"]}
          empty="No agents."
          rows={[
            [
              <span key="a" className="font-mono text-xs">
                {agent.slug}
              </span>,
              agent.parentAgentId ? "child" : "genesis",
              <Badge key="s" tone="accent">
                {agent.state}
              </Badge>,
            ],
          ]}
        />
      </Card>
    </div>
  );
}
