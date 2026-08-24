import { PrismaClient } from "@prisma/client";

declare global {
  // Reuse the client across Next.js hot reloads.
  // eslint-disable-next-line no-var
  var __genesisPrisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  globalThis.__genesisPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__genesisPrisma = prisma;
}

export type { PrismaClient };
export * from "@prisma/client";
