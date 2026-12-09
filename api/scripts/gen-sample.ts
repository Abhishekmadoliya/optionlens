/** Generates sample/nifty_chain.csv: prices come from Black-Scholes with a volatility smile, rounded to 0.05. */
import { writeFileSync } from 'fs';
import { bsPrice } from '../src/engine/bs';
import { yearsToExpiry } from '../src/engine/time';

const spot = 24000;
const expiry = '2026-12-29';
const T = yearsToExpiry('2026-12-08T10:00:00+05:30', expiry);
const r = 0.065;
const tick = (x: number) => Math.max(0.05, Math.round(x * 20) / 20);
const lines = ['symbol,expiry,strike,type,ltp,bid,ask,oi'];
for (let k = 22500; k <= 25500; k += 100) {
  const m = Math.log(k / spot);
  const iv = 0.135 + 0.9 * m * m - 0.12 * m; // smile with put skew
  for (const type of ['CE', 'PE'] as const) {
    const p = tick(bsPrice(type, spot, k, T, r, iv));
    const spread = Math.max(0.05, tick(p * 0.01));
    const oi = Math.round((150000 * Math.exp(-Math.abs(m) * 25)) / 75) * 75;
    lines.push(
      `NIFTY,${expiry},${k},${type},${p.toFixed(2)},${tick(p - spread / 2).toFixed(2)},${tick(p + spread / 2).toFixed(2)},${oi}`,
    );
  }
}
writeFileSync('../sample/nifty_chain.csv', lines.join('\n') + '\n');
console.log(`wrote ${lines.length - 1} rows, T=${T.toFixed(5)}y`);
