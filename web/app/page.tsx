'use client';
import Link from 'next/link';
import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { ChainSummary, RowError, SavedStrategy } from '@/lib/types';
import { useRequireAuth } from '@/lib/useRequireAuth';

export default function Dashboard() {
  const ready = useRequireAuth();
  const [chains, setChains] = useState<ChainSummary[] | null>(null);
  const [strategies, setStrategies] = useState<SavedStrategy[]>([]);
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [spot, setSpot] = useState('24000');
  const [lotSize, setLotSize] = useState('75');
  const [snap, setSnap] = useState('2026-12-08T10:00');
  const [error, setError] = useState('');
  const [rowErrors, setRowErrors] = useState<RowError[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, s] = await Promise.all([
        api<ChainSummary[]>('/chains'),
        api<SavedStrategy[]>('/strategies'),
      ]);
      setChains(c);
      setStrategies(s);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load');
    }
  }, []);
  useEffect(() => {
    if (ready) void load();
  }, [ready, load]);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    setCsv(await f.text());
  }

  async function upload(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setRowErrors([]);
    try {
      await api('/chains', {
        body: { csv, spot: Number(spot), lotSize: Number(lotSize), snapshotTime: snap },
      });
      setCsv('');
      setFileName('');
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setRowErrors(err.rowErrors ?? []);
      } else setError('Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    await api(`/strategies/${id}`, { method: 'DELETE' });
    await load();
  }

  if (!ready) return null;
  const sum = (s: SavedStrategy) =>
    s.legs.map((l) => `${l.side === 'BUY' ? '+' : '−'}${l.lots} ${l.strike} ${l.type}`).join(', ');

  return (
    <>
      <h1>Option chains</h1>
      <p className="sub">Upload a snapshot, then build a strategy from its prices.</p>

      <form className="panel" onSubmit={upload}>
        <h2>Upload a chain</h2>
        <div className="row">
          <div style={{ flex: '2 1 220px' }}>
            <label htmlFor="file">CSV file (symbol, expiry, strike, type, ltp, bid, ask, oi)</label>
            <input id="file" type="file" accept=".csv,text/csv" onChange={onFile} required={!csv} />
          </div>
          <div>
            <label htmlFor="spot">Spot price</label>
            <input
              id="spot"
              type="number"
              step="0.05"
              min="0"
              required
              value={spot}
              onChange={(e) => setSpot(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="lot">Lot size</label>
            <input
              id="lot"
              type="number"
              min="1"
              step="1"
              required
              value={lotSize}
              onChange={(e) => setLotSize(e.target.value)}
            />
          </div>
          <div style={{ flex: '2 1 200px' }}>
            <label htmlFor="snap">Snapshot time (IST)</label>
            <input
              id="snap"
              type="datetime-local"
              required
              value={snap}
              onChange={(e) => setSnap(e.target.value)}
            />
          </div>
          <button disabled={busy || !csv}>{busy ? 'Uploading…' : 'Upload'}</button>
        </div>
        <p className="small muted">
          {fileName ? `Selected: ${fileName}. ` : ''}No file?{' '}
          <a href="/nifty_chain.csv" download>
            Download the sample NIFTY chain
          </a>{' '}
          (spot 24000, lot 75, snapshot 2026-12-08 10:00).
        </p>
        {error && (
          <div className="err" role="alert">
            {error}
          </div>
        )}
        {rowErrors.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Line</th>
                  <th>Field</th>
                  <th style={{ textAlign: 'left' }}>Problem</th>
                </tr>
              </thead>
              <tbody>
                {rowErrors.slice(0, 50).map((r, i) => (
                  <tr key={i}>
                    <td>{r.row}</td>
                    <td>{r.field}</td>
                    <td style={{ textAlign: 'left' }}>{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rowErrors.length > 50 && (
              <p className="small muted">…and {rowErrors.length - 50} more.</p>
            )}
          </div>
        )}
      </form>

      <div className="panel">
        <h2>Your chains</h2>
        {chains === null ? (
          <p className="muted">Loading…</p>
        ) : chains.length === 0 ? (
          <p className="muted">No chains yet. Upload the sample file above to get started.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Expiry</th>
                  <th>Spot</th>
                  <th>Lot</th>
                  <th>Snapshot</th>
                  <th>Rows</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {chains.map((c) => (
                  <tr key={c.id}>
                    <td>{c.symbol}</td>
                    <td>{c.expiry}</td>
                    <td>{c.spot}</td>
                    <td>{c.lotSize}</td>
                    <td>{c.snapshotTime.replace('T', ' ')}</td>
                    <td>{c.rowCount}</td>
                    <td>
                      <Link href={`/builder?chain=${c.id}`}>Build strategy</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Saved strategies</h2>
        {strategies.length === 0 ? (
          <p className="muted">Nothing saved yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <tbody>
                {strategies.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td className="muted" style={{ textAlign: 'left' }}>
                      {sum(s)}
                    </td>
                    <td>
                      <Link href={`/builder?chain=${s.chainId}&strategy=${s.id}`}>Open</Link>{' '}
                      <button className="link" onClick={() => void remove(s.id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
