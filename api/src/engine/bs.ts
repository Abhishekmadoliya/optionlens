import { normCdf, normPdf } from './normal';
import { Greeks, OptionType } from './types';

function d1d2(S: number, K: number, T: number, r: number, sigma: number) {
  const sd = sigma * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / sd;
  return { d1, d2: d1 - sd, sd };
}

export function intrinsic(type: OptionType, S: number, K: number): number {
  return type === 'CE' ? Math.max(S - K, 0) : Math.max(K - S, 0);
}

/** European Black-Scholes price, no dividends. Falls back to intrinsic when T<=0 or sigma<=0. */
export function bsPrice(
  type: OptionType,
  S: number,
  K: number,
  T: number,
  r: number,
  sigma: number,
): number {
  if (T <= 0) return intrinsic(type, S, K);
  const disc = Math.exp(-r * T);
  if (sigma <= 0 || S <= 0) {
    return type === 'CE' ? Math.max(S - K * disc, 0) : Math.max(K * disc - S, 0);
  }
  const { d1, d2 } = d1d2(S, K, T, r, sigma);
  return type === 'CE'
    ? S * normCdf(d1) - K * disc * normCdf(d2)
    : K * disc * normCdf(-d2) - S * normCdf(-d1);
}

/**
 * Greeks for ONE unit of the underlying, long position.
 * theta: per calendar day (annual / 365). vega: per 1 IV point (per 0.01 of sigma).
 */
export function bsGreeks(
  type: OptionType,
  S: number,
  K: number,
  T: number,
  r: number,
  sigma: number,
): Greeks {
  if (T <= 0 || sigma <= 0 || S <= 0) {
    const itm = type === 'CE' ? S > K : S < K;
    return { delta: itm ? (type === 'CE' ? 1 : -1) : 0, gamma: 0, theta: 0, vega: 0 };
  }
  const disc = Math.exp(-r * T);
  const { d1, d2 } = d1d2(S, K, T, r, sigma);
  const pdf = normPdf(d1);
  const common = -(S * pdf * sigma) / (2 * Math.sqrt(T));
  const thetaYear =
    type === 'CE' ? common - r * K * disc * normCdf(d2) : common + r * K * disc * normCdf(-d2);
  return {
    delta: type === 'CE' ? normCdf(d1) : normCdf(d1) - 1,
    gamma: pdf / (S * sigma * Math.sqrt(T)),
    theta: thetaYear / 365,
    vega: (S * pdf * Math.sqrt(T)) / 100,
  };
}
