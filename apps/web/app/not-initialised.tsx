import { Card } from "@/components/ui";

export function NotInitialised() {
  return (
    <Card title="Agent not initialised">
      <p className="text-sm text-slate-400">
        No agent record found. Create the database schema and seed the agent, then reload:
      </p>
      <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-surface p-3 font-mono text-xs text-slate-300">
        npm run db:push{"\n"}npm run db:seed
      </pre>
    </Card>
  );
}
