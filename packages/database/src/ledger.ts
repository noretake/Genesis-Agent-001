import type { Prisma } from "@prisma/client";
import type { LedgerEventType } from "@genesis/shared";
import { prisma } from "./client.js";

export interface LedgerEntry {
  agentId: string;
  type: LedgerEventType;
  summary: string;
  payload?: Record<string, unknown>;
  /** Private events stay out of the public dashboard feed. */
  isPublic?: boolean;
}

const REDACTED_KEYS = ["privatekey", "private_key", "mnemonic", "seed", "secret", "apikey", "api_key", "token"];

/** Strips anything that looks like key material before it can reach the ledger. */
export function sanitizePayload(payload: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (REDACTED_KEYS.some((needle) => key.toLowerCase().includes(needle))) {
      clean[key] = "[redacted]";
      continue;
    }
    clean[key] =
      value && typeof value === "object" && !Array.isArray(value)
        ? sanitizePayload(value as Record<string, unknown>)
        : value;
  }
  return clean;
}

export async function recordEvent(entry: LedgerEntry) {
  return prisma.agentEvent.create({
    data: {
      agentId: entry.agentId,
      type: entry.type,
      summary: entry.summary,
      payload: sanitizePayload(entry.payload ?? {}) as Prisma.InputJsonObject,
      public: entry.isPublic ?? true,
    },
  });
}

export async function listEvents(agentId: string, limit = 50, onlyPublic = true) {
  return prisma.agentEvent.findMany({
    where: { agentId, ...(onlyPublic ? { public: true } : {}) },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
