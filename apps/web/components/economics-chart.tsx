"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface SeriesPoint {
  day: string;
  revenue: number;
  expenses: number;
  net: number;
}

const AXIS = { stroke: "#475569", fontSize: 11 } as const;
const TOOLTIP = {
  contentStyle: { background: "#111820", border: "1px solid #1f2a37", borderRadius: 8, fontSize: 12 },
} as const;

export function CashflowChart({ data }: { data: SeriesPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data}>
        <CartesianGrid stroke="#1f2a37" vertical={false} />
        <XAxis dataKey="day" tick={AXIS} tickFormatter={(day: string) => day.slice(5)} />
        <YAxis tick={AXIS} />
        <Tooltip {...TOOLTIP} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="revenue" name="Revenue" fill="#34d399" />
        <Bar dataKey="expenses" name="Expenses" fill="#f87171" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function NetWorthChart({ data }: { data: SeriesPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data}>
        <CartesianGrid stroke="#1f2a37" vertical={false} />
        <XAxis dataKey="day" tick={AXIS} tickFormatter={(day: string) => day.slice(5)} />
        <YAxis tick={AXIS} />
        <Tooltip {...TOOLTIP} />
        <Area dataKey="net" name="Cumulative net" stroke="#38bdf8" fill="#38bdf822" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
