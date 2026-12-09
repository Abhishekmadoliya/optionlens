export type Fill = {
  id: string;
  symbol: string; // e.g. 'NIFTY 29DEC 24000 CE'
  side: "BUY" | "SELL";
  lots: number;
  price: number; // premium per unit
  time: string; // ISO with offset, e.g. '2026-12-01T09:20:15+05:30'
};

export type Position = {
  symbol: string;
  qty: number;
  avgPrice: number;
  realised: number;
};
/** Lot size per underlying, from the instrument master. NOT a constant: it differs by index and is revised by the exchange. */
export type LotSizes = Record<string, number>;

export const BROKERAGE_PER_FILL = 20; // rupees. Assumption: the feed has no order id, so each fill is charged.
export const STT_RATE_ON_SELL = 0.001; // illustrative; apply to SELL premium turnover only. Check the current rate.

const underlying = (symbol: string) => symbol.split(" ")[0];
const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0);
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function lotSizeOf(symbol: string, lotSizes: LotSizes): number {
  const size = lotSizes[underlying(symbol)];
  if (!size) throw new Error(`No lot size for ${symbol}`);
  return size;
}

/** Validates, drops replayed fills (same id) and orders by execution time, then by id. */
export function cleanFills(fills: Fill[]): Fill[] {
  const seen = new Set<string>();
  const out: Fill[] = [];
  for (const f of fills) {
    if (!Number.isInteger(f.lots) || f.lots <= 0)
      throw new Error(`Bad lots on fill ${f.id}`);
    if (!(f.price >= 0) || !Number.isFinite(f.price))
      throw new Error(`Bad price on fill ${f.id}`);
    if (Number.isNaN(Date.parse(f.time)))
      throw new Error(`Bad time on fill ${f.id}`);
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    out.push(f);
  }
  return out.sort(
    (a, b) =>
      Date.parse(a.time) - Date.parse(b.time) || a.id.localeCompare(b.id),
  );
}

export function buildPositions(
  fills: Fill[],
  lotSizes: LotSizes,
): Map<string, Position> {
  const positions = new Map<string, Position>();
  for (const f of cleanFills(fills)) {
    const qty = f.lots * lotSizeOf(f.symbol, lotSizes);
    const signed = f.side === "BUY" ? qty : -qty;
    const pos = positions.get(f.symbol) ?? {
      symbol: f.symbol,
      qty: 0,
      avgPrice: 0,
      realised: 0,
    };

    if (pos.qty === 0) {
      pos.avgPrice = f.price; // fresh position: cost is the fill price, not an average with stale state
      pos.qty = signed;
    } else if (sign(pos.qty) === sign(signed)) {
      const total = Math.abs(pos.qty) + Math.abs(signed);
      pos.avgPrice =
        (pos.avgPrice * Math.abs(pos.qty) + f.price * Math.abs(signed)) / total; // quantity-weighted
      pos.qty += signed;
    } else {
      const closing = Math.min(Math.abs(signed), Math.abs(pos.qty));
      // long closed by a sale gains (price - avg); short closed by a buy gains (avg - price)
      pos.realised += (f.price - pos.avgPrice) * closing * sign(pos.qty);
      const remaining = Math.abs(signed) - closing;
      pos.qty += signed;
      if (pos.qty === 0) pos.avgPrice = 0;
      else if (remaining > 0) pos.avgPrice = f.price; // flipped through zero: the remainder opens at this fill's price
    }
    positions.set(f.symbol, pos);
  }
  return positions;
}

export function dayPnl(
  fills: Fill[],
  ltp: Record<string, number>,
  lotSizes: LotSizes,
) {
  const positions = buildPositions(fills, lotSizes);
  let realised = 0;
  let unrealised = 0;
  let charges = 0;
  const unpriced: string[] = [];

  for (const p of positions.values()) {
    realised += p.realised;
    if (p.qty === 0) continue;
    const px = ltp[p.symbol];
    if (px === undefined || !Number.isFinite(px))
      unpriced.push(p.symbol); // flag it, never show NaN
    else unrealised += (px - p.avgPrice) * p.qty;
  }
  for (const f of cleanFills(fills)) {
    const turnover = f.price * f.lots * lotSizeOf(f.symbol, lotSizes); // premium x quantity, not x lots
    charges += BROKERAGE_PER_FILL;
    if (f.side === "SELL") charges += turnover * STT_RATE_ON_SELL;
  }

  // Round each part once, then derive the total from the rounded parts so the screen always adds up.
  const r = round2(realised);
  const u = round2(unrealised);
  const c = round2(charges);
  return {
    realised: r,
    unrealised: u,
    charges: c,
    total: round2(r + u - c),
    unpriced,
  };
}
