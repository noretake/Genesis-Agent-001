import { base, baseSepolia, sepolia, type Chain } from "viem/chains";

export interface NetworkDefinition {
  key: string;
  chain: Chain;
  /** Testnets only are permitted in V0.1. */
  testnet: boolean;
  usdc: `0x${string}` | null;
  explorer: string;
}

export const NETWORKS: Record<string, NetworkDefinition> = {
  "base-sepolia": {
    key: "base-sepolia",
    chain: baseSepolia,
    testnet: true,
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    explorer: "https://sepolia.basescan.org",
  },
  sepolia: {
    key: "sepolia",
    chain: sepolia,
    testnet: true,
    usdc: null,
    explorer: "https://sepolia.etherscan.io",
  },
  base: {
    key: "base",
    chain: base,
    testnet: false,
    usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    explorer: "https://basescan.org",
  },
};

export const DEFAULT_NETWORK = "base-sepolia";

export function resolveNetwork(key: string = DEFAULT_NETWORK): NetworkDefinition {
  const network = NETWORKS[key];
  if (!network) {
    throw new Error(`Unknown network "${key}". Known: ${Object.keys(NETWORKS).join(", ")}`);
  }
  return network;
}

/** V0.1 guardrail: refuse to operate against a mainnet configuration. */
export function assertTestnet(key: string): NetworkDefinition {
  const network = resolveNetwork(key);
  if (!network.testnet) {
    throw new Error(`Network "${key}" is not a testnet. V0.1 refuses to run against mainnet.`);
  }
  return network;
}

export function explorerTxUrl(networkKey: string, txHash: string): string {
  return `${resolveNetwork(networkKey).explorer}/tx/${txHash}`;
}

export function explorerAddressUrl(networkKey: string, address: string): string {
  return `${resolveNetwork(networkKey).explorer}/address/${address}`;
}
