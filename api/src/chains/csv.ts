import { ChainRow } from '../engine/types';

export interface RowError {
  row: number; // 1-based line number in the file (header = line 1)
  field: string;
  message: string;
}

export interface ParsedChain {
  symbol: string | null;
  expiry: string | null;
  rows: ChainRow[];
  errors: RowError[];
}

const HEADER = ['symbol', 'expiry', 'strike', 'type', 'ltp', 'bid', 'ask', 'oi'];

function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === ',' && !q) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function num(v: string): number {
  return v === '' ? NaN : Number(v);
}

/** Pure CSV parser + validator. Collects every error instead of stopping at the first. */
export function parseChainCsv(text: string): ParsedChain {
  const errors: RowError[] = [];
  const rows: ChainRow[] = [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const header = splitLine(lines[0] ?? '').map((h) => h.toLowerCase());
  const missing = HEADER.filter((h) => !header.includes(h));
  if (missing.length) {
    return {
      symbol: null,
      expiry: null,
      rows,
      errors: [{ row: 1, field: 'header', message: `Missing column(s): ${missing.join(', ')}` }],
    };
  }
  const idx = Object.fromEntries(HEADER.map((h) => [h, header.indexOf(h)]));
  const seen = new Set<string>();
  let symbol: string | null = null;
  let expiry: string | null = null;

  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '') continue;
    const line = i + 1;
    const c = splitLine(lines[i]);
    const err = (field: string, message: string) => errors.push({ row: line, field, message });
    const before = errors.length;

    const sym = c[idx.symbol] ?? '';
    const exp = c[idx.expiry] ?? '';
    const type = (c[idx.type] ?? '').toUpperCase();
    const strike = num(c[idx.strike] ?? '');
    const [ltp, bid, ask, oi] = [idx.ltp, idx.bid, idx.ask, idx.oi].map((k) => num(c[k] ?? ''));

    if (!sym) err('symbol', 'Symbol is required.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exp) || Number.isNaN(Date.parse(exp))) {
      err('expiry', 'Expiry must be a valid date in YYYY-MM-DD format.');
    }
    if (type !== 'CE' && type !== 'PE') err('type', 'Type must be CE or PE.');
    if (!(strike > 0)) err('strike', 'Strike must be a positive number.');
    for (const [name, v] of [
      ['ltp', ltp],
      ['bid', bid],
      ['ask', ask],
      ['oi', oi],
    ] as const) {
      if (Number.isNaN(v)) err(name, `${name} must be a number.`);
      else if (v < 0) err(name, `${name} cannot be negative.`);
    }
    if (bid > ask) err('bid', `Bid (${bid}) is above ask (${ask}).`);

    if (errors.length === before) {
      const key = `${strike}|${type}`;
      if (seen.has(key)) err('strike', `Duplicate strike + type: ${strike} ${type}.`);
      seen.add(key);
      if (symbol === null) symbol = sym;
      if (expiry === null) expiry = exp;
      if (sym !== symbol) err('symbol', `Mixed symbols: expected ${symbol}, found ${sym}.`);
      if (exp !== expiry)
        err(
          'expiry',
          `Mixed expiries: expected ${expiry}, found ${exp}. Upload one expiry per snapshot.`,
        );
    }
    if (errors.length === before)
      rows.push({ strike, type: type as 'CE' | 'PE', ltp, bid, ask, oi });
  }
  if (errors.length === 0 && rows.length === 0) {
    errors.push({ row: 1, field: 'file', message: 'The file has no data rows.' });
  }
  return { symbol, expiry, rows, errors };
}
