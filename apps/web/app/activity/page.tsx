import { Badge, Card, Table } from "@/components/ui";
import { getAgentOrNull, getDashboardData } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;
  const { events } = await getDashboardData();

  return (
    <Card title="Event ledger" description="Append-only public record of everything the agent did.">
      <Table
        head={["When", "Event", "Summary", "Payload"]}
        empty="No events yet."
        rows={events.map((event) => [
          <span key="when" className="font-mono text-xs text-slate-500">
            {event.createdAt.toISOString().slice(0, 19).replace("T", " ")}
          </span>,
          <Badge key="type">{event.type}</Badge>,
          event.summary,
          <code key="payload" className="block max-w-md break-words text-xs text-slate-500">
            {JSON.stringify(event.payload)}
          </code>,
        ])}
      />
    </Card>
  );
}
