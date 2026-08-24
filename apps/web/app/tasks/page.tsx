import { formatUsd } from "@genesis/shared";
import { Badge, Card, Table } from "@/components/ui";
import { getAgentOrNull, getDashboardData } from "@/lib/data";
import { NotInitialised } from "../not-initialised";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  if (!(await getAgentOrNull())) return <NotInitialised />;
  const { tasks } = await getDashboardData();

  return (
    <Card title="Tasks" description="Work the agent has committed to, with its budget and realised earnings.">
      <Table
        head={["Created", "Task", "Status", "Budget", "Spent", "Earned"]}
        empty="No tasks yet."
        rows={tasks.map((task) => [
          <span key="when" className="font-mono text-xs text-slate-500">
            {task.createdAt.toISOString().slice(0, 10)}
          </span>,
          <span key="title" className="text-slate-200">
            {task.title}
            <span className="mt-1 block max-w-md text-xs text-slate-500">{task.description}</span>
          </span>,
          <Badge
            key="status"
            tone={task.status === "COMPLETED" ? "positive" : task.status === "FAILED" ? "negative" : "neutral"}
          >
            {task.status}
          </Badge>,
          formatUsd(Number(task.budgetUsd)),
          formatUsd(Number(task.spentUsd)),
          formatUsd(Number(task.earnedUsd)),
        ])}
      />
    </Card>
  );
}
