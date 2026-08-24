"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ApprovalActions({ approvalId }: { approvalId: string }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function decide(decision: "approve" | "reject") {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/approvals/${approvalId}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-founder-token": token },
        body: JSON.stringify({ decision }),
      });
      const data = (await response.json()) as Record<string, unknown>;
      setMessage(response.ok ? String(data.detail ?? data.status ?? "ok") : String(data.error ?? response.status));
      if (response.ok) router.refresh();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <input
        type="password"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        placeholder="Founder token"
        className="w-40 rounded border border-border bg-surface px-2 py-1 font-mono text-xs outline-none focus:border-accent"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || token.length === 0}
          onClick={() => decide("approve")}
          className="rounded border border-positive/50 px-2 py-1 text-xs text-positive disabled:opacity-40"
        >
          Approve
        </button>
        <button
          type="button"
          disabled={busy || token.length === 0}
          onClick={() => decide("reject")}
          className="rounded border border-negative/50 px-2 py-1 text-xs text-negative disabled:opacity-40"
        >
          Reject
        </button>
      </div>
      {message && <p className="max-w-xs text-xs text-slate-500">{message}</p>}
    </div>
  );
}
