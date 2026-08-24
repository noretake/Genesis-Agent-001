import {
  createWalletClient,
  http,
  type Account,
  type Address,
  type Chain,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { AgentSigner, SignerTransactionRequest } from "./signer.js";

export interface LocalSignerOptions {
  privateKey: string;
  rpcUrl: string;
  chain: Chain;
}

/**
 * Development signer. Reads the key from the server-side environment, keeps it
 * in a closure, and exposes only address + signing operations. Testnet only.
 */
export class LocalDevSigner implements AgentSigner {
  readonly kind = "local";
  readonly canSign = true;

  private readonly account: Account;
  private readonly client: ReturnType<typeof createWalletClient>;

  constructor({ privateKey, rpcUrl, chain }: LocalSignerOptions) {
    if (typeof window !== "undefined") {
      throw new Error("LocalDevSigner must never be instantiated in browser code");
    }
    const normalised = privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`;
    this.account = privateKeyToAccount(normalised as Hex);
    this.client = createWalletClient({ account: this.account, chain, transport: http(rpcUrl) });
  }

  async getAddress(): Promise<Address> {
    return this.account.address;
  }

  async signTransaction(tx: SignerTransactionRequest): Promise<Hex> {
    return this.client.signTransaction({
      account: this.account,
      chain: this.client.chain,
      to: tx.to,
      value: tx.value ?? 0n,
      data: tx.data,
    });
  }

  async sendTransaction(tx: SignerTransactionRequest): Promise<Hex> {
    return this.client.sendTransaction({
      account: this.account,
      chain: this.client.chain,
      to: tx.to,
      value: tx.value ?? 0n,
      data: tx.data,
    });
  }

  /** Redacts the signer in logs and error traces. */
  toJSON() {
    return { kind: this.kind, address: this.account.address };
  }
}
