import { parseChainCsv } from './csv';

const H = 'symbol,expiry,strike,type,ltp,bid,ask,oi';

describe('parseChainCsv', () => {
  it('accepts a clean file', () => {
    const r = parseChainCsv(
      `${H}\nNIFTY,2026-12-29,24000,CE,200,199,201,1000\nNIFTY,2026-12-29,24000,PE,150,149,151,900\n`,
    );
    expect(r.errors).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.symbol).toBe('NIFTY');
  });
  it('reports bid above ask with the failing line number', () => {
    const r = parseChainCsv(`${H}\nNIFTY,2026-12-29,24000,CE,200,205,201,1000\n`);
    expect(r.errors).toEqual([expect.objectContaining({ row: 2, field: 'bid' })]);
  });
  it('reports negative prices and duplicates', () => {
    const r = parseChainCsv(
      `${H}\nNIFTY,2026-12-29,24000,CE,-5,1,2,1\nNIFTY,2026-12-29,24100,CE,100,99,101,1\nNIFTY,2026-12-29,24100,CE,100,99,101,1\n`,
    );
    expect(r.errors.map((e) => [e.row, e.field])).toEqual([
      [2, 'ltp'],
      [4, 'strike'],
    ]);
  });
  it('reports missing columns and mixed expiries', () => {
    expect(parseChainCsv('symbol,strike\nNIFTY,1').errors[0].message).toMatch(/Missing column/);
    const r = parseChainCsv(
      `${H}\nNIFTY,2026-12-29,24000,CE,200,199,201,1\nNIFTY,2027-01-26,24000,PE,1,1,1,1\n`,
    );
    expect(r.errors[0].field).toBe('expiry');
  });
});
