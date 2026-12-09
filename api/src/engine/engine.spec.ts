import { analyse } from './analyse';
import { bsGreeks, bsPrice } from './bs';
import { impliedVol } from './iv';
import { normCdf } from './normal';
import { PricedLeg, payoffSummary } from './payoff';
import { yearsToExpiry } from './time';
import { ChainRow, ChainSnapshot, EngineError, Leg } from './types';

const LOT = 75;
const R = 0.065;

function chain(
  rows: Array<[number, 'CE' | 'PE', number]>,
  over: Partial<ChainSnapshot> = {},
): ChainSnapshot {
  const r: ChainRow[] = rows.map(([strike, type, ltp]) => ({
    strike,
    type,
    ltp,
    bid: ltp,
    ask: ltp,
    oi: 1,
  }));
  return {
    symbol: 'NIFTY',
    expiry: '2026-12-29',
    spot: 24000,
    lotSize: LOT,
    snapshotTime: '2026-12-08T10:00:00+05:30',
    rows: r,
    ...over,
  };
}

describe('normal cdf', () => {
  it('matches known values', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 12);
    expect(normCdf(1)).toBeCloseTo(0.8413447460685429, 12);
    expect(normCdf(-1.96)).toBeCloseTo(0.024997895148220435, 12);
    expect(normCdf(8)).toBeCloseTo(1, 12);
  });
});

describe('Black-Scholes', () => {
  it('matches the textbook example S=K=100, T=1, r=5%, sigma=20%', () => {
    expect(bsPrice('CE', 100, 100, 1, 0.05, 0.2)).toBeCloseTo(10.4506, 4);
    expect(bsPrice('PE', 100, 100, 1, 0.05, 0.2)).toBeCloseTo(5.5735, 4);
  });

  it('holds put-call parity: C - P = S - K e^(-rT)', () => {
    for (const [S, K, T, sigma] of [
      [24000, 24000, 28 / 365, 0.15],
      [24000, 23000, 7 / 365, 0.22],
      [24000, 25500, 90 / 365, 0.31],
      [52000, 51000, 3 / 365, 0.12],
    ]) {
      const c = bsPrice('CE', S, K, T, R, sigma);
      const p = bsPrice('PE', S, K, T, R, sigma);
      expect(c - p).toBeCloseTo(S - K * Math.exp(-R * T), 8);
    }
  });

  it('Greeks agree with finite differences of the price', () => {
    const [S, K, T, sigma] = [24000, 24200, 28 / 365, 0.16];
    for (const type of ['CE', 'PE'] as const) {
      const g = bsGreeks(type, S, K, T, R, sigma);
      const h = 1;
      const up = bsPrice(type, S + h, K, T, R, sigma);
      const dn = bsPrice(type, S - h, K, T, R, sigma);
      const mid = bsPrice(type, S, K, T, R, sigma);
      expect(g.delta).toBeCloseTo((up - dn) / (2 * h), 6);
      expect(g.gamma).toBeCloseTo((up - 2 * mid + dn) / (h * h), 6);
      const dv = 1e-4;
      expect(g.vega).toBeCloseTo(
        (bsPrice(type, S, K, T, R, sigma + dv) - bsPrice(type, S, K, T, R, sigma - dv)) /
          (2 * dv) /
          100,
        5,
      );
      const dt = 1e-5;
      const thetaYear =
        -(bsPrice(type, S, K, T + dt, R, sigma) - bsPrice(type, S, K, T - dt, R, sigma)) / (2 * dt);
      expect(g.theta).toBeCloseTo(thetaYear / 365, 4);
    }
  });
});

describe('implied volatility solver', () => {
  it('recovers a known volatility across strikes, types and maturities', () => {
    const cases: Array<['CE' | 'PE', number, number, number]> = [
      ['CE', 24000, 28 / 365, 0.18],
      ['PE', 23500, 28 / 365, 0.27],
      ['CE', 24800, 5 / 365, 0.09],
      ['PE', 24000, 180 / 365, 0.45],
      ['CE', 24000, 1 / 365, 0.14],
    ];
    for (const [type, K, T, sigma] of cases) {
      const price = bsPrice(type, 24000, K, T, R, sigma);
      const res = impliedVol(type, price, 24000, K, T, R);
      expect(res.status).toBe('OK');
      expect(res.iv).toBeCloseTo(sigma, 6);
    }
  });

  it('marks, rather than throws, when no IV exists', () => {
    const T = 28 / 365;
    expect(impliedVol('CE', 500, 24000, 23000, T, R).status).toBe('BELOW_INTRINSIC');
    expect(impliedVol('CE', 0, 24000, 24000, T, R).status).toBe('ZERO_PRICE');
    expect(impliedVol('CE', 30000, 24000, 24000, T, R).status).toBe('ABOVE_MAX');
    expect(impliedVol('CE', Number.NaN, 24000, 24000, T, R).iv).toBeNull();
  });
});

describe('time to expiry', () => {
  it('counts calendar time from snapshot to 15:30 IST on expiry, /365', () => {
    // 1 Dec 09:20 IST -> 29 Dec 15:30 IST = 28 days 6h10m
    const days = 28 + (6 * 60 + 10) / (24 * 60);
    expect(yearsToExpiry('2026-12-01T09:20:00+05:30', '2026-12-29')).toBeCloseTo(days / 365, 10);
  });
  it('treats an offset-less snapshot as IST and equals the explicit +05:30 form', () => {
    expect(yearsToExpiry('2026-12-08T10:00', '2026-12-29')).toBe(
      yearsToExpiry('2026-12-08T10:00:00+05:30', '2026-12-29'),
    );
  });
  it('rejects a snapshot at or after expiry', () => {
    expect(() => yearsToExpiry('2026-12-29T15:30:00+05:30', '2026-12-29')).toThrow(EngineError);
    expect(() => yearsToExpiry('2026-12-30T09:00:00+05:30', '2026-12-29')).toThrow(EngineError);
    expect(() => yearsToExpiry('2026-12-29T15:29:00+05:30', '2026-12-29')).not.toThrow();
  });
});

describe('payoff, by hand', () => {
  // Bull call spread: BUY 24000 CE @200, SELL 24200 CE @100, 1 lot x 75.
  // Net debit 100/unit. Max profit = (200-100)*75 = 7,500. Max loss = 100*75 = 7,500. BE = 24,100.
  it('bull call spread', () => {
    const c = chain([
      [24000, 'CE', 200],
      [24200, 'CE', 100],
    ]);
    const legs: Leg[] = [
      { side: 'BUY', type: 'CE', strike: 24000, lots: 1 },
      { side: 'SELL', type: 'CE', strike: 24200, lots: 1 },
    ];
    const r = analyse({ chain: c, legs });
    expect(r.netPremium).toBe(-7500);
    expect(r.maxProfit).toBe(7500);
    expect(r.maxLoss).toBe(7500);
    expect(r.breakevens).toEqual([24100]);
  });

  // Iron condor: BUY 23800 PE @40, SELL 23900 PE @80, SELL 24100 CE @85, BUY 24200 CE @45.
  // Net credit = 80+85-40-45 = 80/unit. Max profit = 80*75 = 6,000.
  // Max loss = (wing 100 - credit 80)*75 = 1,500. BEs = 23900-80 = 23,820 and 24100+80 = 24,180.
  it('iron condor', () => {
    const c = chain([
      [23800, 'PE', 40],
      [23900, 'PE', 80],
      [24100, 'CE', 85],
      [24200, 'CE', 45],
    ]);
    const legs: Leg[] = [
      { side: 'BUY', type: 'PE', strike: 23800, lots: 1 },
      { side: 'SELL', type: 'PE', strike: 23900, lots: 1 },
      { side: 'SELL', type: 'CE', strike: 24100, lots: 1 },
      { side: 'BUY', type: 'CE', strike: 24200, lots: 1 },
    ];
    const r = analyse({ chain: c, legs });
    expect(r.netPremium).toBe(6000);
    expect(r.maxProfit).toBe(6000);
    expect(r.maxLoss).toBe(1500);
    expect(r.breakevens).toEqual([23820, 24180]);
  });

  // Short straddle: SELL 24000 CE @150, SELL 24000 PE @140. Credit 290/unit.
  // Max profit 290*75 = 21,750. Loss unlimited upside; downside loss is large but finite. BEs 23,710 / 24,290.
  it('short straddle has unlimited loss', () => {
    const c = chain([
      [24000, 'CE', 150],
      [24000, 'PE', 140],
    ]);
    const legs: Leg[] = [
      { side: 'SELL', type: 'CE', strike: 24000, lots: 1 },
      { side: 'SELL', type: 'PE', strike: 24000, lots: 1 },
    ];
    const r = analyse({ chain: c, legs });
    expect(r.maxLoss).toBe('Unlimited');
    expect(r.maxProfit).toBe(21750);
    expect(r.breakevens).toEqual([23710, 24290]);
  });

  it('long straddle has unlimited profit and a finite max loss equal to the debit', () => {
    const c = chain([
      [24000, 'CE', 150],
      [24000, 'PE', 140],
    ]);
    const r = analyse({
      chain: c,
      legs: [
        { side: 'BUY', type: 'CE', strike: 24000, lots: 1 },
        { side: 'BUY', type: 'PE', strike: 24000, lots: 1 },
      ],
    });
    expect(r.maxProfit).toBe('Unlimited');
    expect(r.maxLoss).toBe(21750);
  });

  it('a short put alone: profit capped at premium, loss finite because S cannot go below 0', () => {
    const legs: PricedLeg[] = [{ side: 'SELL', type: 'PE', strike: 24000, qty: 75, entry: 100 }];
    const s = payoffSummary(legs);
    expect(s.maxProfit).toBe(7500);
    expect(s.maxLoss).toBe((24000 - 100) * 75);
    expect(s.breakevens).toEqual([23900]);
  });

  it('lots scale every rupee figure', () => {
    const c = chain([
      [24000, 'CE', 200],
      [24200, 'CE', 100],
    ]);
    const r = analyse({
      chain: c,
      legs: [
        { side: 'BUY', type: 'CE', strike: 24000, lots: 3 },
        { side: 'SELL', type: 'CE', strike: 24200, lots: 3 },
      ],
    });
    expect(r.maxProfit).toBe(22500);
    expect(r.breakevens).toEqual([24100]);
  });
});

describe('analysis behaviour', () => {
  const T = 21 / 365;
  const iv = 0.15;
  const px = (type: 'CE' | 'PE', K: number) =>
    Math.round(bsPrice(type, 24000, K, T, R, iv) * 20) / 20;

  it('signs Greeks for sold legs and scales by lots x lot size', () => {
    const c = chain([[24000, 'CE', 250]], { snapshotTime: '2026-12-08T15:30:00+05:30' });
    const buy = analyse({ chain: c, legs: [{ side: 'BUY', type: 'CE', strike: 24000, lots: 2 }] });
    const sell = analyse({
      chain: c,
      legs: [{ side: 'SELL', type: 'CE', strike: 24000, lots: 2 }],
    });
    expect(sell.netGreeks.delta).toBeCloseTo(-buy.netGreeks.delta, 4);
    expect(sell.netGreeks.theta).toBeCloseTo(-buy.netGreeks.theta, 2);
    expect(buy.netGreeks.delta).toBeGreaterThan(0);
    expect(buy.netGreeks.theta).toBeLessThan(0);
    expect(Math.abs(buy.netGreeks.delta)).toBeLessThanOrEqual(2 * LOT);
  });

  it('does not crash when a leg has no IV; marks it and drops the today curve', () => {
    const c = chain([
      [23000, 'CE', 500],
      [24100, 'CE', px('CE', 24100)],
    ]);
    const r = analyse({
      chain: c,
      legs: [
        { side: 'BUY', type: 'CE', strike: 23000, lots: 1 },
        { side: 'SELL', type: 'CE', strike: 24100, lots: 1 },
      ],
    });
    expect(r.legs[0].iv).toBeNull();
    expect(r.legs[0].ivStatus).toBe('BELOW_INTRINSIC');
    expect(r.greeksComplete).toBe(false);
    expect(r.curve.every((p) => p.today === null)).toBe(true);
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.maxProfit).not.toBeNaN();
  });

  it('today curve converges to the expiry payoff as days forward reach expiry', () => {
    const c = chain([
      [23900, 'PE', px('PE', 23900)],
      [24100, 'CE', px('CE', 24100)],
    ]);
    const legs: Leg[] = [
      { side: 'SELL', type: 'PE', strike: 23900, lots: 1 },
      { side: 'SELL', type: 'CE', strike: 24100, lots: 1 },
    ];
    const r = analyse({ chain: c, legs, daysForward: 365 });
    for (const p of r.curve) expect(p.today).toBeCloseTo(p.expiry, 2);
  });

  it('rejects a leg that is not in the chain and bad leg counts', () => {
    const c = chain([[24000, 'CE', 200]]);
    expect(() =>
      analyse({ chain: c, legs: [{ side: 'BUY', type: 'PE', strike: 24000, lots: 1 }] }),
    ).toThrow(/No 24000 PE/);
    expect(() => analyse({ chain: c, legs: [] })).toThrow(EngineError);
    expect(() =>
      analyse({ chain: c, legs: [{ side: 'BUY', type: 'CE', strike: 24000, lots: 0 }] }),
    ).toThrow(EngineError);
  });
});
