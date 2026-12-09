import { Limit } from './types';

export const inr = (n: number, dp = 0) =>
  `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
export const limit = (v: Limit) => (v === 'Unlimited' ? 'Unlimited' : inr(v));
export const num = (n: number, dp = 2) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
