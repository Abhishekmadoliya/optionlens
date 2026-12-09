import { bsGreeks, bsPrice } from './bs';
import { IvStatus, OptionType } from './types';

const SIGMA_MIN = 1e-4; // 0.01%
const SIGMA_MAX = 5; // 500%
const PRICE_TOL = 1e-9;

export interface IvResult {
  iv: number | null;
  status: IvStatus;
}

/**
 * Implied volatility by safeguarded Newton-Raphson: Newton steps inside a
 * bisection bracket. Price is strictly increasing in sigma, so the bracket
 * always shrinks and the method cannot diverge. Never throws.
 */
export function impliedVol(
  type: OptionType,
  price: number,
  S: number,
  K: number,
  T: number,
  r: number,
): IvResult {
  if (!Number.isFinite(price) || !(price > 0)) return { iv: null, status: 'ZERO_PRICE' };
  if (!(T > 0) || !(S > 0) || !(K > 0)) return { iv: null, status: 'NO_CONVERGENCE' };

  const disc = Math.exp(-r * T);
  const lower = type === 'CE' ? Math.max(S - K * disc, 0) : Math.max(K * disc - S, 0);
  const upper = type === 'CE' ? S : K * disc;

  if (price < lower - 1e-6) return { iv: null, status: 'BELOW_INTRINSIC' };
  if (price > upper + 1e-6) return { iv: null, status: 'ABOVE_MAX' };

  let lo = SIGMA_MIN;
  let hi = SIGMA_MAX;
  if (bsPrice(type, S, K, T, r, lo) > price) return { iv: null, status: 'NO_TIME_VALUE' };
  if (bsPrice(type, S, K, T, r, hi) < price) return { iv: null, status: 'NO_CONVERGENCE' };

  let x = 0.2;
  for (let i = 0; i < 200; i++) {
    const f = bsPrice(type, S, K, T, r, x) - price;
    if (Math.abs(f) < PRICE_TOL) return { iv: x, status: 'OK' };
    if (f > 0) hi = x;
    else lo = x;
    const vegaRaw = bsGreeks(type, S, K, T, r, x).vega * 100;
    let next = vegaRaw > 1e-12 ? x - f / vegaRaw : NaN;
    if (!(next > lo && next < hi)) next = 0.5 * (lo + hi);
    if (Math.abs(next - x) < 1e-13) return { iv: next, status: 'OK' };
    x = next;
  }
  return { iv: null, status: 'NO_CONVERGENCE' };
}
