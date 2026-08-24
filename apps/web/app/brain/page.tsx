import { formatUsd } from "@genesis/shared";
import { Card, Table } from "@/components/ui";
import { config, getAgentOrNull, getDashboardData } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

export default async function BrainPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;
  const { decisions } = await getDashboardData();

  return (
    <div className="space-y-6">
      <Card title="Reasoning layer" description="Provider-neutral AgentLLM. Reasoning is advisory; policy is binding.">
        <Table
          head={["Setting", "Value"]}
          empty=""
          rows={[
            ["Provider", config.aiProvider],
            ["Model", config.aiModel ?? "deterministic heuristic"],
            ["Network", config.network],
          ].map(([label, value]) => [
            <span key="l" className="text-slate-400">
              {label}
            </span>,
            <span key="v" className="font-mono text-xs">
              {value}
            </span>,
          ])}
        />
      </Card>

      <Card
        title="Decision log"
        description="Concise auditable summaries only — the agent never publishes internal deliberation."
      >
        <Table
          head={["When", "Objective", "Summary", "Plan", "Outcome", "Impact"]}
          empty="No decisions recorded yet."
          rows={decisions.map((decision) => [
            <span key="when" className="font-mono text-xs text-slate-500">
              {decision.createdAt.toISOString().slice(0, 19).replace("T", " ")}
            </span>,
            decision.objective,
            <span key="summary" className="block max-w-sm text-xs text-slate-400">
              {decision.decisionSummary}
            </span>,
            <span key="plan" className="block max-w-sm text-xs text-slate-500">
              {decision.proposedAction}
            </span>,
            <span key="outcome" className="text-xs text-slate-400">
              {decision.actualOutcome ?? "pending"}
            </span>,
            <span key="impact" className="font-mono text-xs">
              {decision.financialImpactUsd === null ? "—" : formatUsd(Number(decision.financialImpactUsd))}
            </span>,
          ])}
        />
      </Card>
    </div>
  );
}
