import type { Metadata } from "next";
import Link from "next/link";
import { AGENT_NAME, AGENT_TAGLINE } from "@genesis/shared";
import "./globals.css";

export const metadata: Metadata = {
  title: `${AGENT_NAME} — ${AGENT_TAGLINE}`,
  description: "Public dashboard for an autonomous economic agent: treasury, activity, policy and audit trail.",
};

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/treasury", label: "Treasury" },
  { href: "/activity", label: "Activity" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/tasks", label: "Tasks" },
  { href: "/economics", label: "Economics" },
  { href: "/trust", label: "Trust" },
  { href: "/brain", label: "Brain" },
  { href: "/audit", label: "Audit" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="mx-auto max-w-6xl px-6 py-8">
          <header className="mb-8">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{AGENT_TAGLINE}</p>
            <h1 className="mt-1 text-2xl font-semibold text-slate-100">{AGENT_NAME}</h1>
            <nav className="mt-5 flex flex-wrap gap-2 text-sm">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-lg border border-border px-3 py-1.5 text-slate-300 transition hover:border-accent/50 hover:text-accent"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </header>
          {children}
          <footer className="mt-12 border-t border-border pt-6 text-xs text-slate-600">
            V0.1 — testnet only. The agent reasons; the policy engine and smart contracts enforce.
          </footer>
        </div>
      </body>
    </html>
  );
}
