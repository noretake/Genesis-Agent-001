import { prisma } from "@genesis/database";
import { bootstrapRuntime, type CycleReport } from "@genesis/runtime";
import { formatUsd } from "@genesis/shared";

const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;

function log(message: string): void {
  process.stdout.write(`[${new Date().toISOString()}] ${message}\n`);
}

function report(cycle: CycleReport): void {
  const { observation, analysis, plan } = cycle;
  log(
    `observe: state=${observation.state} treasury=${formatUsd(observation.treasuryUsd)} ` +
      `runway=${Number.isFinite(observation.runwayDays) ? `${observation.runwayDays.toFixed(1)}d` : "n/a"} ` +
      `milestone=${observation.milestone.progressPct.toFixed(4)}%`,
  );
  log(`analyze: ${analysis.summary} (health ${analysis.healthScore})`);
  log(`plan: ${plan.objective}`);
  for (const result of cycle.results) {
    log(`execute: ${result.proposal.kind} → ${result.status} — ${result.detail}`);
  }
  if (cycle.results.length === 0) {
    log("execute: no actions this cycle");
  }
}

async function main(): Promise<void> {
  const once = process.argv.includes("--once");
  const intervalMs = Number(process.env.AGENT_INTERVAL_MS ?? DEFAULT_INTERVAL_MS);

  const { runtime, config } = await bootstrapRuntime({ log });
  log(`Genesis Agent #001 runtime on ${config.network} (AI provider: ${config.aiProvider})`);

  let running = true;
  const stop = (signal: string) => {
    log(`received ${signal}, finishing current cycle then exiting`);
    running = false;
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));

  do {
    try {
      report(await runtime.runCycle());
    } catch (error) {
      log(`cycle failed: ${(error as Error).message}`);
    }
    if (once || !running) break;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  } while (running);

  await prisma.$disconnect();
}

main().catch(async (error: unknown) => {
  log(`fatal: ${(error as Error).message}`);
  await prisma.$disconnect();
  process.exit(1);
});
