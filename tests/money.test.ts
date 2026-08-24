import { describe, expect, it } from "vitest";
import { DEFAULT_PRICES, formatUsd, fromUsd, runwayDays, shortAddress, toUsd } from "@genesis/shared";

describe("valuation", () => {
  it("converts assets to USD with approved prices", () => {
    expect(toUsd(2, "ETH", DEFAULT_PRICES)).toBe(6000);
    expect(toUsd(25, "USDC", DEFAULT_PRICES)).toBe(25);
  });

  it("converts USD back into asset amounts", () => {
    expect(fromUsd(6000, "ETH", DEFAULT_PRICES)).toBe(2);
    expect(fromUsd(0, "ETH", DEFAULT_PRICES)).toBe(0);
  });

  it("formats USD and addresses for the dashboard", () => {
    expect(formatUsd(1234.5)).toContain("1,234.50");
    expect(shortAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe("0x1234…5678");
  });
});

describe("runway", () => {
  it("divides treasury by daily burn", () => {
    expect(runwayDays(300, 10)).toBe(30);
  });

  it("is unbounded with no burn and zero when insolvent", () => {
    expect(runwayDays(300, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(runwayDays(0, 10)).toBe(0);
    expect(runwayDays(-5, 10)).toBe(0);
  });
});
