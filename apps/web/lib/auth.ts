import { timingSafeEqual } from "node:crypto";

export class UnauthorisedError extends Error {
  constructor() {
    super("Founder authorisation required");
    this.name = "UnauthorisedError";
  }
}

/**
 * Founder-only mutations are gated by a server-side token. If no token is
 * configured, every mutation is refused: the dashboard stays read-only rather
 * than failing open.
 */
export function assertFounder(request: Request): void {
  const expected = process.env.FOUNDER_API_TOKEN ?? "";
  const provided = request.headers.get("x-founder-token") ?? "";
  if (expected.length === 0 || provided.length !== expected.length) throw new UnauthorisedError();
  if (!timingSafeEqual(Buffer.from(provided), Buffer.from(expected))) throw new UnauthorisedError();
}
