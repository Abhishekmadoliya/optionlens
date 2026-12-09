// Mirrors api/src/engine/types.ts (the API is the source of truth for these shapes).
export type Side = 'BUY' | 'SELL';
export type OptionType = 'CE' | 'PE';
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
export interface ChainSummary {
  id: string;
  symbol: string;
  expiry: string;
  spot: number;
  lotSize: number;
  snapshotTime: string;
  rowCount: number;
}
export interface ChainDetail extends ChainSummary {
  rows: ChainRow[];
}
export interface Greeks {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}
export type Limit = number | 'Unlimited';
export interface LegResult {
  leg: Leg;
  entryPrice: number;
  iv: number | null;
  ivStatus: string;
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
  netPremium: number;
  maxProfit: Limit;
  maxLoss: Limit;
  breakevens: number[];
  curve: CurvePoint[];
  warnings: string[];
  scenario: { ivShift: number; daysForward: number };
}
export interface AnalysisResponse {
  id: string | null;
  chainId: string;
  legs: Leg[];
  result: AnalysisResult;
}
export interface SavedStrategy {
  id: string;
  name: string;
  chainId: string;
  createdAt: string;
  legs: Leg[];
}
export interface RowError {
  row: number;
  field: string;
  message: string;
}
