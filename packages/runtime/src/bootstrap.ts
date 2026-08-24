import { createAgentLLM } from "@genesis/ai";
import { assertTestnet } from "@genesis/blockchain";
import { getActivePolicy, requireAgent } from "@genesis/database";
import { AgentState, loadRuntimeConfig, type RuntimeConfig } from "@genesis/shared";
import { createToolRegistry, type ToolContext } from "@genesis/tools";
import { createAgentSigner } from "@genesis/wallet";
import { GenesisAgentRuntime, type RuntimeDeps } from "./agent.js";

export interface BootstrapOptions {
  log?: (message: string) => void;
}

export interface Bootstrapped {
  runtime: GenesisAgentRuntime;
  deps: RuntimeDeps;
  config: RuntimeConfig;
}

/**
 * Wires the runtime from environment configuration and the database. Refuses to
 * start against a mainnet configuration and defaults to a read-only signer.
 */
export async function bootstrapRuntime({ log }: BootstrapOptions = {}): Promise<Bootstrapped> {
  const config = loadRuntimeConfig();
  const network = assertTestnet(config.network);

  const agent = await requireAgent();
  const policy = await getActivePolicy(agent.id);

  const operating = agent.wallets.find((wallet) => wallet.kind === "AGENT_OPERATING");
  const treasury = agent.wallets.find((wallet) => wallet.kind === "MASTER_TREASURY");

  const signer = createAgentSigner({ chain: network.chain, rpcUrl: config.rpcUrl });
  const llm = createAgentLLM({
    provider: config.aiProvider,
    model: config.aiModel,
    onFallback: (error) => log?.(`AI provider fell back to heuristic: ${(error as Error).message}`),
  });

  const toolContext: ToolContext = {
    agentId: agent.id,
    network: config.network,
    state: agent.state as AgentState,
    paused: agent.paused,
    prices: config.prices,
    milestoneTargetUsd: config.milestoneTargetUsd,
    policy,
    agentAddress: operating?.address ?? (await signer.getAddress()),
    treasuryAddress: treasury?.address ?? null,
  };

  const deps: RuntimeDeps = {
    agentId: agent.id,
    network: config.network,
    prices: config.prices,
    milestoneTargetUsd: config.milestoneTargetUsd,
    policy,
    llm,
    registry: createToolRegistry(),
    signer,
    toolContext,
    log,
  };

  return { runtime: new GenesisAgentRuntime(deps), deps, config };
}
