export type OptionType = 'CE' | 'PE';
export type Side = 'BUY' | 'SELL';

export interface Leg {
  side: Side;
  type: OptionType;
  strike: number;
  lots: number;
}

export interface ChainRow {
  strike: number;
  type: OptionType;
  ltp: number;
  bid: number;
  ask: number;
  oi: number;
}

export interface ChainSnapshot {
  symbol: string;
  expiry: string; // YYYY-MM-DD, expires 15:30 IST
  spot: number;
  lotSize: number;
  snapshotTime: string; // ISO; no offset => IST
  rows: ChainRow[];
}

export type IvStatus =
  'OK' | 'ZERO_PRICE' | 'BELOW_INTRINSIC' | 'NO_TIME_VALUE' | 'ABOVE_MAX' | 'NO_CONVERGENCE';

export interface Greeks {
  delta: number;
  gamma: number;
  theta: number; // per calendar day
  vega: number; // per 1 IV point
}

export type Limit = number | 'Unlimited';

export interface LegResult {
  leg: Leg;
  entryPrice: number;
  iv: number | null; // decimal, 0.18 = 18%
  ivStatus: IvStatus;
  /** Position-level Greeks: signed for BUY/SELL and scaled by lots x lotSize. */
  greeks: Greeks | null;
}

export interface CurvePoint {
  spot: number;
  expiry: number;
  today: number | null;
}

export interface AnalysisResult {
  symbol: string;
  expiry: string;
  spot: number;
  lotSize: number;
  yearsToExpiry: number;
  rate: number;
  legs: LegResult[];
  netGreeks: Greeks;
  greeksComplete: boolean;
  /** Positive = net credit received, negative = net debit paid (rupees). */
  netPremium: number;
  /** Rupees. Positive magnitude, or 'Unlimited'. */
  maxProfit: Limit;
  maxLoss: Limit;
  breakevens: number[];
  curve: CurvePoint[];
  warnings: string[];
  scenario: { ivShift: number; daysForward: number };
}

export class EngineError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}
