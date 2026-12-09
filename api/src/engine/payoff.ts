import { intrinsic } from './bs';
import { Limit, OptionType, Side } from './types';

export interface PricedLeg {
  side: Side;
  type: OptionType;
  strike: number;
  qty: number; // lots x lotSize
  entry: number; // premium per unit
}

const EPS = 1e-9;
const dir = (s: Side) => (s === 'BUY' ? 1 : -1);

/** Strategy P&L (rupees) at expiry if the underlying finishes at S. */
export function expiryPnl(legs: PricedLeg[], S: number): number {
  return legs.reduce(
    (sum, l) => sum + dir(l.side) * l.qty * (intrinsic(l.type, S, l.strike) - l.entry),
    0,
  );
}

export interface PayoffSummary {
  maxProfit: Limit;
  maxLoss: Limit;
  breakevens: number[];
}

/**
 * Exact payoff statistics. The expiry payoff is piecewise linear with kinks only at
 * strikes, so extremes occur at S=0 or a strike, and beyond the highest strike the
 * slope is the net signed call quantity (puts are worth 0 there). Breakevens are the
 * zero crossings of those straight segments. Nothing is read from a sampled grid.
 */
export function payoffSummary(legs: PricedLeg[]): PayoffSummary {
  const strikes = [...new Set(legs.map((l) => l.strike))].sort((a, b) => a - b);
  const nodes = [0, ...strikes.filter((k) => k > 0)];
  const vals = nodes.map((s) => expiryPnl(legs, s));
  const rightSlope = legs
    .filter((l) => l.type === 'CE')
    .reduce((s, l) => s + dir(l.side) * l.qty, 0);

  const best = Math.max(...vals);
  const worst = Math.min(...vals);
  const maxProfit: Limit = rightSlope > EPS ? 'Unlimited' : Math.max(best, 0);
  const maxLoss: Limit = rightSlope < -EPS ? 'Unlimited' : Math.max(-worst, 0);

  const roots: number[] = [];
  for (let i = 1; i < nodes.length; i++) {
    if (Math.abs(vals[i]) < EPS) roots.push(nodes[i]);
  }
  for (let i = 0; i < nodes.length - 1; i++) {
    const [a, b, fa, fb] = [nodes[i], nodes[i + 1], vals[i], vals[i + 1]];
    if (fa * fb < 0 && Math.abs(fa) > EPS && Math.abs(fb) > EPS) {
      roots.push(a + (-fa * (b - a)) / (fb - fa));
    }
  }
  const last = nodes[nodes.length - 1];
  const fLast = vals[vals.length - 1];
  if (Math.abs(rightSlope) > EPS) {
    const root = last - fLast / rightSlope;
    if (root > last + EPS) roots.push(root);
  }
  const breakevens = [...new Set(roots.map((r) => Math.round(r * 100) / 100))].sort(
    (a, b) => a - b,
  );
  return { maxProfit, maxLoss, breakevens };
}
