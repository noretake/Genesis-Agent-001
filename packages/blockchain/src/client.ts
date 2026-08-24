import { createPublicClient, http, type PublicClient } from "viem";
import { resolveNetwork } from "./chains.js";

const clients = new Map<string, PublicClient>();

export interface PublicClientOptions {
  network?: string;
  rpcUrl?: string;
}

export function getPublicClient({ network, rpcUrl }: PublicClientOptions = {}): PublicClient {
  const networkKey = network ?? process.env.NETWORK ?? "base-sepolia";
  const definition = resolveNetwork(networkKey);
  const url = rpcUrl ?? process.env.RPC_URL ?? definition.chain.rpcUrls.default.http[0];
  const cacheKey = `${networkKey}:${url}`;

  const cached = clients.get(cacheKey);
  if (cached) return cached;

  const client = createPublicClient({ chain: definition.chain, transport: http(url) }) as PublicClient;
  clients.set(cacheKey, client);
  return client;
}
