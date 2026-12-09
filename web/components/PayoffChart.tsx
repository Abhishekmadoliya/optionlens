'use client';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { inr } from '@/lib/format';
import { CurvePoint } from '@/lib/types';

interface Props {
  curve: CurvePoint[];
  spot: number;
  breakevens: number[];
}

export default function PayoffChart({ curve, spot, breakevens }: Props) {
  const hasToday = curve.some((p) => p.today !== null);
  return (
    <div
      style={{ width: '100%', height: 360 }}
      role="img"
      aria-label="Profit and loss versus underlying price at expiry and today"
    >
      <ResponsiveContainer>
        <LineChart data={curve} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
          <XAxis
            dataKey="spot"
            type="number"
            domain={['dataMin', 'dataMax']}
            tick={{ fill: 'var(--muted)', fontSize: 12 }}
            tickFormatter={(v: number) => v.toLocaleString('en-IN')}
          />
          <YAxis
            tick={{ fill: 'var(--muted)', fontSize: 12 }}
            tickFormatter={(v: number) => inr(v)}
            width={80}
          />
          <Tooltip
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              color: 'var(--ink)',
            }}
            labelFormatter={(v) => `Underlying ${Number(v).toLocaleString('en-IN')}`}
            formatter={(v: number, name: string) => [inr(v), name]}
          />
          <Legend />
          <ReferenceLine y={0} stroke="var(--muted)" />
          <ReferenceLine
            x={spot}
            stroke="var(--muted)"
            strokeDasharray="4 4"
            label={{ value: 'Spot', fill: 'var(--muted)', fontSize: 12, position: 'insideTopLeft' }}
          />
          {breakevens.map((b) => (
            <ReferenceLine key={b} x={b} stroke="var(--accent)" strokeDasharray="2 4" />
          ))}
          <Line
            name="At expiry"
            dataKey="expiry"
            stroke="var(--ink)"
            strokeWidth={2.5}
            dot={false}
            isAnimationActive={false}
          />
          {hasToday && (
            <Line
              name="Today (Black-Scholes)"
              dataKey="today"
              stroke="var(--accent)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
