import type { Address, Hex } from "viem";
import { getAddress } from "viem";
import { SignerUnavailableError, type AgentSigner, type SignerTransactionRequest } from "./signer.js";

/** Default signer: knows the agent address, holds no key, can never move funds. */
export class ReadonlySigner implements AgentSigner {
  readonly kind = "readonly";
  readonly canSign = false;

  private readonly address: Address;

  constructor(address: string) {
    this.address = getAddress(address);
  }

  async getAddress(): Promise<Address> {
    return this.address;
  }

  async signTransaction(_tx: SignerTransactionRequest): Promise<Hex> {
    throw new SignerUnavailableError(this.kind);
  }

  async sendTransaction(_tx: SignerTransactionRequest): Promise<Hex> {
    throw new SignerUnavailableError(this.kind);
  }
}
