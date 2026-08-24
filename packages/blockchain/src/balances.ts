import { formatEther, formatUnits, getAddress, type Address } from "viem";
import { toUsd, type PriceTable } from "@genesis/shared";
import { erc20Abi } from "./abis.js";
import { getPublicClient } from "./client.js";
import { resolveNetwork } from "./chains.js";

export interface AssetBalance {
  asset: "ETH" | "USDC";
  amount: number;
  amountUsd: number;
}

export interface WalletBalance {
  address: string;
  network: string;
  assets: AssetBalance[];
  totalUsd: number;
  /** Set when the RPC call failed; balances then read as zero. */
  error: string | null;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/** Reads live on-chain balances. Never throws: RPC failures degrade to zeros. */
export async function readWalletBalance(
  address: string,
  network: string,
  prices: PriceTable,
): Promise<WalletBalance> {
  const empty: WalletBalance = { address, network, assets: [], totalUsd: 0, error: null };
  if (!address || address.toLowerCase() === ZERO_ADDRESS) {
    return { ...empty, error: "No wallet address configured" };
  }

  try {
    const checksummed = getAddress(address);
    const client = getPublicClient({ network });
    const definition = resolveNetwork(network);

    const nativeWei = await client.getBalance({ address: checksummed });
    const ethAmount = Number(formatEther(nativeWei));
    const assets: AssetBalance[] = [
      { asset: "ETH", amount: ethAmount, amountUsd: toUsd(ethAmount, "ETH", prices) },
    ];

    if (definition.usdc) {
      const [raw, decimals] = await Promise.all([
        client.readContract({
          address: definition.usdc,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [checksummed],
        }),
        client.readContract({ address: definition.usdc, abi: erc20Abi, functionName: "decimals" }),
      ]);
      const usdcAmount = Number(formatUnits(raw as bigint, Number(decimals)));
      assets.push({ asset: "USDC", amount: usdcAmount, amountUsd: toUsd(usdcAmount, "USDC", prices) });
    }

    return {
      address: checksummed,
      network,
      assets,
      totalUsd: assets.reduce((sum, asset) => sum + asset.amountUsd, 0),
      error: null,
    };
  } catch (error) {
    return { ...empty, error: error instanceof Error ? error.message : "Unknown RPC error" };
  }
}

export async function readNativeBalance(address: Address, network: string): Promise<bigint> {
  return getPublicClient({ network }).getBalance({ address });
}
