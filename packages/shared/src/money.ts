import type { Currency } from "./types.js";

/** Approved price table. V0.1 stand-in for a price oracle. */
export interface PriceTable {
  ETH: number;
  USDC: number;
  USD: number;
}

export const DEFAULT_PRICES: PriceTable = { ETH: 3000, USDC: 1, USD: 1 };

export function toUsd(amount: number, currency: Currency, prices: PriceTable = DEFAULT_PRICES): number {
  return round2(amount * prices[currency]);
}

export function fromUsd(amountUsd: number, currency: Currency, prices: PriceTable = DEFAULT_PRICES): number {
  const price = prices[currency];
  if (price <= 0) return 0;
  return amountUsd / price;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPct(value: number, digits = 2): string {
  return `${value.toFixed(digits)}%`;
}

/** Runway in days. Infinite burn-free operation reports Infinity. */
export function runwayDays(treasuryUsd: number, burnPerDayUsd: number): number {
  if (burnPerDayUsd <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, treasuryUsd / burnPerDayUsd);
}

export function shortAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
