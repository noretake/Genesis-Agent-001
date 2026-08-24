import { AGENT_SLUG, DEFAULT_POLICY, type PolicyConfig } from "@genesis/shared";
import { prisma } from "./client.js";
import { num } from "./decimal.js";

export async function getAgent(slug: string = AGENT_SLUG) {
  return prisma.agent.findUnique({
    where: { slug },
    include: { wallets: true, trust: { include: { founder: true } }, founder: true },
  });
}

export async function requireAgent(slug: string = AGENT_SLUG) {
  const agent = await getAgent(slug);
  if (!agent) {
    throw new Error(`Agent "${slug}" not initialised. Run: npm run db:seed`);
  }
  return agent;
}

export async function getActivePolicy(agentId: string): Promise<PolicyConfig> {
  const policy = await prisma.policy.findFirst({
    where: { agentId, active: true },
    orderBy: { version: "desc" },
  });
  if (!policy) return DEFAULT_POLICY;
  return {
    maxTransactionUsd: num(policy.maxTransactionUsd),
    maxDailySpendUsd: num(policy.maxDailySpendUsd),
    minimumReserveUsd: num(policy.minimumReserveUsd),
    requireApprovalAboveUsd: num(policy.requireApprovalAboveUsd),
    allowedNetworks: policy.allowedNetworks,
    allowedAssets: policy.allowedAssets,
    allowedDestinations: policy.allowedDestinations,
  };
}

/** Writes a new active policy version; previous versions are retained for audit. */
export async function publishPolicy(agentId: string, config: PolicyConfig) {
  const latest = await prisma.policy.findFirst({
    where: { agentId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  await prisma.policy.updateMany({ where: { agentId, active: true }, data: { active: false } });
  return prisma.policy.create({
    data: {
      agentId,
      version,
      active: true,
      maxTransactionUsd: config.maxTransactionUsd,
      maxDailySpendUsd: config.maxDailySpendUsd,
      minimumReserveUsd: config.minimumReserveUsd,
      requireApprovalAboveUsd: config.requireApprovalAboveUsd,
      allowedNetworks: config.allowedNetworks,
      allowedAssets: config.allowedAssets,
      allowedDestinations: config.allowedDestinations,
    },
  });
}

export async function setPaused(agentId: string, paused: boolean) {
  return prisma.agent.update({ where: { id: agentId }, data: { paused } });
}
