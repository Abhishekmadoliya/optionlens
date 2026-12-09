/**
 * Run against the corrected code:   npm test
 * Run against the original (fails): npm run test:original
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const impl = require(
  process.env.TARGET === "original" ? "./original" : "./fixed",
);
import type { Fill } from "./fixed";

const LOTS = { NIFTY: 75, BANKNIFTY: 30 }; // BANKNIFTY size here is a test fixture, not market data
const SYM = "NIFTY 29DEC 24000 CE";
let n = 0;
const fill = (
  side: "BUY" | "SELL",
  lots: number,
  price: number,
  time = "2026-12-01T09:20:00+05:30",
  symbol = SYM,
): Fill => ({ id: `f${++n}`, symbol, side, lots, price, time });
const pnl = (fills: Fill[], ltp: Record<string, number>) =>
  impl.dayPnl(fills, ltp, LOTS);
const pos = (fills: Fill[], symbol = SYM) =>
  impl.buildPositions(fills, LOTS).get(symbol);

describe("MOST DANGEROUS: cost basis of a new position", () => {
  it("a single buy at 100 has avg price 100 and no unrealised P&L when LTP is 100", () => {
    const fills = [fill("BUY", 1, 100)];
    expect(pos(fills).avgPrice).toBe(100);
    expect(pnl(fills, { [SYM]: 100 }).unrealised).toBe(0);
  });
});

describe("other mistakes", () => {
  it("quantity-weighted average on adding: 75 @100 then 225 @200 => 175", () => {
    expect(pos([fill("BUY", 1, 100), fill("BUY", 3, 200)]).avgPrice).toBe(175);
  });
  it("short closed higher is a LOSS: sell @100, buy back @110 => -750", () => {
    expect(
      pnl([fill("SELL", 1, 100), fill("BUY", 1, 110)], { [SYM]: 110 }).realised,
    ).toBe(-750);
  });
  it("long closed higher is a gain: buy @100, sell @110 => +750", () => {
    expect(
      pnl([fill("BUY", 1, 100), fill("SELL", 1, 110)], { [SYM]: 110 }).realised,
    ).toBe(750);
  });
  it("flip through zero: buy 1 @100, sell 2 @120 => +1500 realised, short 75 @120, unrealised +750 at LTP 110", () => {
    const fills = [fill("BUY", 1, 100), fill("SELL", 2, 120)];
    const p = pos(fills);
    expect([p.qty, p.avgPrice]).toEqual([-75, 120]);
    const r = pnl(fills, { [SYM]: 110 });
    expect([r.realised, r.unrealised]).toEqual([1500, 750]);
  });
  it("re-opening after a full close starts from the new price", () => {
    const fills = [
      fill("BUY", 1, 100),
      fill("SELL", 1, 110),
      fill("BUY", 1, 60),
    ];
    expect(pos(fills).avgPrice).toBe(60);
  });
  it("uses each underlying\u2019s own lot size", () => {
    const bn = "BANKNIFTY 30DEC 52000 PE";
    expect(pos([fill("BUY", 2, 100, undefined, bn)], bn).qty).toBe(60);
  });
  it("charges: brokerage per fill, STT on SELL premium x quantity only", () => {
    // sell 1 lot @100: turnover 7500, STT 7.50, brokerage 20. buy 1 lot @90: brokerage 20, no STT.
    const r = pnl([fill("SELL", 1, 100), fill("BUY", 1, 90)], { [SYM]: 90 });
    expect(r.charges).toBe(47.5);
    expect(r.realised).toBe(750);
    expect(r.total).toBe(702.5);
  });
  it("fills delivered out of order are processed by execution time", () => {
    const buy = fill("BUY", 1, 100, "2026-12-01T09:30:00+05:30");
    const sell = fill("SELL", 1, 110, "2026-12-01T10:00:00+05:30");
    expect(pnl([sell, buy], { [SYM]: 110 }).realised).toBe(750);
  });
  it("times are compared as instants, not strings, across offsets", () => {
    const buy = fill("BUY", 1, 100, "2026-12-01T09:30:00+05:30"); // 04:00Z
    const sell = fill("SELL", 1, 110, "2026-12-01T05:00:00Z"); // later instant, smaller string
    expect(pnl([sell, buy], { [SYM]: 110 }).realised).toBe(750);
  });
  it("a replayed fill id is counted once", () => {
    const f = fill("BUY", 1, 100);
    expect(pos([f, { ...f }]).qty).toBe(75);
  });
  it("a missing LTP never produces NaN; the symbol is flagged", () => {
    const r = pnl([fill("BUY", 1, 100)], {});
    expect(Number.isNaN(r.total)).toBe(false);
    expect(r.unpriced).toEqual([SYM]);
  });
  it("a fully closed position needs no LTP", () => {
    const r = pnl([fill("BUY", 1, 100), fill("SELL", 1, 110)], {});
    expect(r.unrealised).toBe(0);
    expect(r.unpriced).toEqual([]);
  });
  it("displayed realised + unrealised - charges equals the displayed total", () => {
    const r = pnl([fill("SELL", 1, 100.37), fill("BUY", 1, 99.11)], {
      [SYM]: 99.11,
    });
    expect(
      Math.round((r.realised + r.unrealised - r.charges) * 100) / 100,
    ).toBe(r.total);
  });
});
