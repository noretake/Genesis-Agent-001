import type { Chain } from "viem";
import { LocalDevSigner } from "./local-signer.js";
import { ReadonlySigner } from "./readonly-signer.js";
import type { AgentSigner } from "./signer.js";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export interface SignerFactoryOptions {
  chain: Chain;
  rpcUrl: string;
  env?: NodeJS.ProcessEnv;
}

/**
 * Resolves the configured signer. Falls back to a read-only signer whenever a
 * key is missing so the system degrades to observation instead of failing open.
 */
export function createAgentSigner({ chain, rpcUrl, env = process.env }: SignerFactoryOptions): AgentSigner {
  const mode = (env.AGENT_WALLET_SIGNER ?? "readonly").toLowerCase();
  const privateKey = env.AGENT_PRIVATE_KEY;

  if (mode === "local" && privateKey && privateKey.length > 0) {
    return new LocalDevSigner({ privateKey, rpcUrl, chain });
  }

  return new ReadonlySigner(env.AGENT_ADDRESS && env.AGENT_ADDRESS.length > 0 ? env.AGENT_ADDRESS : ZERO_ADDRESS);
}
