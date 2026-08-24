import { Prisma } from "@prisma/client";

/** Prisma Decimal -> number for display/arithmetic in USD-scale values. */
export function num(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

export function dec(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value);
}
