import { z } from "zod";
import { DEFAULT_MILESTONE_TARGET_USD } from "./state.js";
import { DEFAULT_PRICES, type PriceTable } from "./money.js";

export interface PolicyConfig {
  maxTransactionUsd: number;
  maxDailySpendUsd: number;
  minimumReserveUsd: number;
  requireApprovalAboveUsd: number;
  allowedNetworks: string[];
  allowedAssets: string[];
  allowedDestinations: string[];
}

export const policyConfigSchema = z.object({
  maxTransactionUsd: z.number().nonnegative(),
  maxDailySpendUsd: z.number().nonnegative(),
  minimumReserveUsd: z.number().nonnegative(),
  requireApprovalAboveUsd: z.number().nonnegative(),
  allowedNetworks: z.array(z.string()).min(1),
  allowedAssets: z.array(z.string()).min(1),
  allowedDestinations: z.array(z.string()),
});

export const DEFAULT_POLICY: PolicyConfig = {
  maxTransactionUsd: 50,
  maxDailySpendUsd: 100,
  minimumReserveUsd: 100,
  requireApprovalAboveUsd: 25,
  allowedNetworks: ["base-sepolia"],
  allowedAssets: ["ETH", "USDC"],
  /** Empty means "no outbound allowlist configured" — outbound value is then blocked. */
  allowedDestinations: [],
};

export interface RuntimeConfig {
  network: string;
  chainId: number;
  rpcUrl: string;
  milestoneTargetUsd: number;
  prices: PriceTable;
  policy: PolicyConfig;
  aiProvider: string;
  aiModel: string | null;
}

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && value !== undefined && value !== "" ? parsed : fallback;
}

/** Reads non-secret runtime configuration. Secrets are read only where needed. */
export function loadRuntimeConfig(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  return {
    network: env.NETWORK ?? "base-sepolia",
    chainId: num(env.CHAIN_ID, 84532),
    rpcUrl: env.RPC_URL ?? "https://sepolia.base.org",
    milestoneTargetUsd: num(env.MILESTONE_TARGET_USD, DEFAULT_MILESTONE_TARGET_USD),
    prices: {
      ETH: num(env.PRICE_ETH_USD, DEFAULT_PRICES.ETH),
      USDC: num(env.PRICE_USDC_USD, DEFAULT_PRICES.USDC),
      USD: 1,
    },
    policy: {
      maxTransactionUsd: num(env.MAX_TRANSACTION_USD, DEFAULT_POLICY.maxTransactionUsd),
      maxDailySpendUsd: num(env.MAX_DAILY_SPEND_USD, DEFAULT_POLICY.maxDailySpendUsd),
      minimumReserveUsd: num(env.MINIMUM_RESERVE_USD, DEFAULT_POLICY.minimumReserveUsd),
      requireApprovalAboveUsd: num(env.REQUIRE_APPROVAL_ABOVE_USD, DEFAULT_POLICY.requireApprovalAboveUsd),
      allowedNetworks: [env.NETWORK ?? "base-sepolia"],
      allowedAssets: DEFAULT_POLICY.allowedAssets,
      allowedDestinations: (env.ALLOWED_DESTINATIONS ?? "")
        .split(",")
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry.length > 0),
    },
    aiProvider: env.AI_PROVIDER ?? "heuristic",
    aiModel: env.AI_MODEL && env.AI_MODEL.length > 0 ? env.AI_MODEL : null,
  };
}
