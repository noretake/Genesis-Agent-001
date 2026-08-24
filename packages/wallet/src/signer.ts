import type { Address, Hex } from "viem";

export interface SignerTransactionRequest {
  to: Address;
  value?: bigint;
  data?: Hex;
  chainId: number;
}

/**
 * The only interface the runtime has to key material. Implementations must
 * never return, log or otherwise surface the private key itself, and must
 * never be constructed in browser code.
 *
 * Replaceable later by Safe, MPC or hardware-backed custody.
 */
export interface AgentSigner {
  readonly kind: string;
  /** True when the signer can actually broadcast transactions. */
  readonly canSign: boolean;
  getAddress(): Promise<Address>;
  signTransaction(tx: SignerTransactionRequest): Promise<Hex>;
  sendTransaction(tx: SignerTransactionRequest): Promise<Hex>;
}

export class SignerUnavailableError extends Error {
  constructor(kind: string) {
    super(`Signer "${kind}" cannot sign transactions. Configure AGENT_WALLET_SIGNER=local with a funded testnet key.`);
    this.name = "SignerUnavailableError";
  }
}
