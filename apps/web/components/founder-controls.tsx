"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pause, Play, RefreshCw } from "lucide-react";

/**
 * Founder-only controls. The token is held in component state and sent as a
 * header; it is never persisted to storage or logged.
 */
export function FounderControls({ paused }: { paused: boolean }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function call(path: string, body: unknown, label: string) {
    setBusy(label);
    setMessage(null);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-founder-token": token },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as Record<string, unknown>;
      setMessage(response.ok ? `${label}: ok` : `${label} failed: ${String(data.error ?? response.status)}`);
      if (response.ok) router.refresh();
    } catch (error) {
      setMessage(`${label} failed: ${(error as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <input
        type="password"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        placeholder="Founder token"
        className="w-full rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-slate-200 outline-none focus:border-accent"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy !== null || token.length === 0}
          onClick={() => call("/api/agent/cycle", {}, "Run cycle")}
          className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm text-slate-200 transition hover:border-accent/60 disabled:opacity-40"
        >
          <RefreshCw className="h-4 w-4" /> Run cycle
        </button>
        <button
          type="button"
          disabled={busy !== null || token.length === 0}
          onClick={() => call("/api/agent/pause", { paused: !paused }, paused ? "Resume" : "Pause")}
          className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm text-slate-200 transition hover:border-warn/60 disabled:opacity-40"
        >
          {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          {paused ? "Resume agent" : "Pause agent"}
        </button>
      </div>
      {busy && <p className="text-xs text-slate-500">{busy}…</p>}
      {message && <p className="text-xs text-slate-400">{message}</p>}
    </div>
  );
}
