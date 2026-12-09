import { bsGreeks, bsPrice } from './bs';
import { impliedVol } from './iv';
import { PricedLeg, expiryPnl, payoffSummary } from './payoff';
import { yearsToExpiry } from './time';
import {
  AnalysisResult,
  ChainSnapshot,
  CurvePoint,
  EngineError,
  Greeks,
  Leg,
  LegResult,
} from './types';

export interface AnalyseInput {
  chain: ChainSnapshot;
  legs: Leg[];
  rate?: number; // decimal, default 0.065
  ivShift?: number; // IV points added to every leg's IV for the "today" curve
  daysForward?: number; // calendar days moved forward for the "today" curve
}

export const DEFAULT_RATE = 0.065;
const round = (x: number, dp: number) => Math.round(x * 10 ** dp) / 10 ** dp;
const dir = (s: string) => (s === 'BUY' ? 1 : -1);

function validateLegs(legs: Leg[]): void {
  if (legs.length < 1 || legs.length > 4) {
    throw new EngineError('BAD_LEG_COUNT', 'A strategy needs 1 to 4 legs.');
  }
  for (const l of legs) {
    if (!Number.isInteger(l.lots) || l.lots < 1) {
      throw new EngineError('BAD_LOTS', 'Lots must be a whole number of at least 1.');
    }
  }
}

export function analyse(input: AnalyseInput): AnalysisResult {
  const { chain, legs } = input;
  const rate = input.rate ?? DEFAULT_RATE;
  const ivShift = input.ivShift ?? 0;
  const daysForward = input.daysForward ?? 0;
  validateLegs(legs);

  const T = yearsToExpiry(chain.snapshotTime, chain.expiry);
  const S = chain.spot;
  const warnings: string[] = [];

  const priced: PricedLeg[] = [];
  const legResults: LegResult[] = legs.map((leg) => {
    const row = chain.rows.find((r) => r.strike === leg.strike && r.type === leg.type);
    if (!row) {
      throw new EngineError(
        'LEG_NOT_IN_CHAIN',
        `No ${leg.strike} ${leg.type} in the uploaded chain.`,
      );
    }
    const qty = leg.lots * chain.lotSize;
    priced.push({ side: leg.side, type: leg.type, strike: leg.strike, qty, entry: row.ltp });

    const { iv, status } = impliedVol(leg.type, row.ltp, S, leg.strike, T, rate);
    let greeks: Greeks | null = null;
    if (iv !== null) {
      const g = bsGreeks(leg.type, S, leg.strike, T, rate, iv);
      const m = dir(leg.side) * qty;
      greeks = { delta: g.delta * m, gamma: g.gamma * m, theta: g.theta * m, vega: g.vega * m };
    } else {
      warnings.push(
        `No implied volatility for ${leg.side} ${leg.strike} ${leg.type} (${status}); excluded from Greeks and the "today" curve.`,
      );
    }
    return { leg, entryPrice: row.ltp, iv, ivStatus: status, greeks };
  });

  const complete = legResults.every((l) => l.greeks !== null);
  const net: Greeks = { delta: 0, gamma: 0, theta: 0, vega: 0 };
  for (const l of legResults) {
    if (!l.greeks) continue;
    net.delta += l.greeks.delta;
    net.gamma += l.greeks.gamma;
    net.theta += l.greeks.theta;
    net.vega += l.greeks.vega;
  }

  const netPremium = priced.reduce((s, l) => s - dir(l.side) * l.qty * l.entry, 0);
  const summary = payoffSummary(priced);

  // Chart range: cover spot, every strike and every breakeven with 5% padding.
  const anchors = [S, ...priced.map((l) => l.strike), ...summary.breakevens];
  const lo = Math.max(0, Math.min(...anchors) * 0.95);
  const hi = Math.max(...anchors) * 1.05;
  const N = 120;
  const grid = new Set<number>([...anchors.filter((a) => a >= lo && a <= hi)]);
  for (let i = 0; i <= N; i++) grid.add(round(lo + ((hi - lo) * i) / N, 2));

  const Tnow = T - daysForward / 365;
  const curve: CurvePoint[] = [...grid]
    .sort((a, b) => a - b)
    .map((spot) => {
      let today: number | null = null;
      if (complete) {
        today = priced.reduce((sum, p, i) => {
          const iv = Math.max((legResults[i].iv as number) + ivShift / 100, 1e-4);
          const value = bsPrice(p.type, spot, p.strike, Tnow, rate, iv);
          return sum + dir(p.side) * p.qty * (value - p.entry);
        }, 0);
        today = round(today, 2);
      }
      return { spot, expiry: round(expiryPnl(priced, spot), 2), today };
    });

  if (daysForward >= T * 365) {
    warnings.push('Days forward reaches expiry; the "today" curve equals the expiry payoff.');
  }

  const lim = (x: number | 'Unlimited') => (x === 'Unlimited' ? x : round(x, 2));
  return {
    symbol: chain.symbol,
    expiry: chain.expiry,
    spot: S,
    lotSize: chain.lotSize,
    yearsToExpiry: T,
    rate,
    legs: legResults.map((l) => ({
      ...l,
      iv: l.iv === null ? null : round(l.iv, 6),
      greeks: l.greeks && {
        delta: round(l.greeks.delta, 4),
        gamma: round(l.greeks.gamma, 6),
        theta: round(l.greeks.theta, 2),
        vega: round(l.greeks.vega, 2),
      },
    })),
    netGreeks: {
      delta: round(net.delta, 4),
      gamma: round(net.gamma, 6),
      theta: round(net.theta, 2),
      vega: round(net.vega, 2),
    },
    greeksComplete: complete,
    netPremium: round(netPremium, 2),
    maxProfit: lim(summary.maxProfit),
    maxLoss: lim(summary.maxLoss),
    breakevens: summary.breakevens,
    curve,
    warnings,
    scenario: { ivShift, daysForward },
  };
}
