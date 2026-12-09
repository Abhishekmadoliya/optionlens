'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { AnalysisResponse, ChainDetail, Leg, OptionType, SavedStrategy } from '@/lib/types';
import { useRequireAuth } from '@/lib/useRequireAuth';

function Builder() {
  const ready = useRequireAuth();
  const router = useRouter();
  const params = useSearchParams();
  const chainId = params.get('chain');
  const strategyId = params.get('strategy');

  const [chain, setChain] = useState<ChainDetail | null>(null);
  const [legs, setLegs] = useState<Leg[]>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready || !chainId) return;
    api<ChainDetail>(`/chains/${chainId}`)
      .then(setChain)
      .catch((e: ApiError) => setError(e.message));
    if (strategyId) {
      api<SavedStrategy>(`/strategies/${strategyId}`)
        .then((s) => {
          setLegs(s.legs);
          setName(s.name);
        })
        .catch((e: ApiError) => setError(e.message));
    }
  }, [ready, chainId, strategyId]);

  const strikes = useMemo(() => {
    const m: Record<OptionType, number[]> = { CE: [], PE: [] };
    chain?.rows.forEach((r) => m[r.type].push(r.strike));
    m.CE.sort((a, b) => a - b);
    m.PE.sort((a, b) => a - b);
    return m;
  }, [chain]);

  const ltp = (l: Leg) => chain?.rows.find((r) => r.strike === l.strike && r.type === l.type)?.ltp;

  function preset(kind: 'straddle' | 'bullcall' | 'condor') {
    if (!chain) return;
    const all = [...new Set(chain.rows.map((r) => r.strike))].sort((a, b) => a - b);
    const near = (t: number, type: OptionType) =>
      strikes[type].reduce((b, k) => (Math.abs(k - t) < Math.abs(b - t) ? k : b), strikes[type][0]);
    const atm = all.reduce(
      (b, k) => (Math.abs(k - chain.spot) < Math.abs(b - chain.spot) ? k : b),
      all[0],
    );
    const step = all.length > 1 ? all[1] - all[0] : 100;
    const L = (side: Leg['side'], type: OptionType, target: number): Leg => ({
      side,
      type,
      strike: near(target, type),
      lots: 1,
    });
    if (kind === 'straddle') {
      setLegs([L('BUY', 'CE', atm), L('BUY', 'PE', atm)]);
      setName('Long straddle');
    }
    if (kind === 'bullcall') {
      setLegs([L('BUY', 'CE', atm), L('SELL', 'CE', atm + 2 * step)]);
      setName('Bull call spread');
    }
    if (kind === 'condor') {
      setLegs([
        L('BUY', 'PE', atm - 3 * step),
        L('SELL', 'PE', atm - 1 * step),
        L('SELL', 'CE', atm + 1 * step),
        L('BUY', 'CE', atm + 3 * step),
      ]);
      setName('Iron condor');
    }
    setError('');
    setNote('');
  }

  const patch = (i: number, p: Partial<Leg>) =>
    setLegs(legs.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const changeType = (i: number, type: OptionType) => {
    const cur = legs[i].strike;
    const k = strikes[type].includes(cur) ? cur : strikes[type][0];
    patch(i, { type, strike: k });
  };
  const addLeg = () =>
    chain &&
    legs.length < 4 &&
    setLegs([
      ...legs,
      { side: 'BUY', type: 'CE', strike: strikes.CE[Math.floor(strikes.CE.length / 2)], lots: 1 },
    ]);

  async function analyse() {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const r = await api<AnalysisResponse>('/analysis', { body: { chainId, legs } });
      router.push(`/results/${r.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Analysis failed');
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setError('');
    setNote('');
    try {
      await api('/strategies', { body: { name: name || 'Untitled strategy', chainId, legs } });
      setNote('Strategy saved.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return null;
  if (!chainId)
    return (
      <div className="err">
        No chain selected. <Link href="/">Pick one</Link>.
      </div>
    );
  if (!chain)
    return error ? (
      <div className="err" role="alert">
        {error}
      </div>
    ) : (
      <p className="muted">Loading chain…</p>
    );

  return (
    <>
      <h1>Build a strategy</h1>
      <p className="sub">
        {chain.symbol} · expiry {chain.expiry} · spot {chain.spot} · lot size {chain.lotSize}
      </p>

      <div className="panel">
        <h2>Presets</h2>
        <div className="row" style={{ justifyContent: 'flex-start' }}>
          <button className="secondary" onClick={() => preset('straddle')}>
            Long straddle
          </button>
          <button className="secondary" onClick={() => preset('bullcall')}>
            Bull call spread
          </button>
          <button className="secondary" onClick={() => preset('condor')}>
            Iron condor
          </button>
        </div>
      </div>

      <div className="panel">
        <h2>Legs ({legs.length}/4)</h2>
        {legs.length === 0 && <p className="muted">Pick a preset or add a leg.</p>}
        {legs.map((l, i) => (
          <div className="legrow" key={i}>
            <div>
              <label htmlFor={`s${i}`}>Action</label>
              <select
                id={`s${i}`}
                value={l.side}
                onChange={(e) => patch(i, { side: e.target.value as Leg['side'] })}
              >
                <option>BUY</option>
                <option>SELL</option>
              </select>
            </div>
            <div>
              <label htmlFor={`t${i}`}>Type</label>
              <select
                id={`t${i}`}
                value={l.type}
                onChange={(e) => changeType(i, e.target.value as OptionType)}
              >
                <option>CE</option>
                <option>PE</option>
              </select>
            </div>
            <div>
              <label htmlFor={`k${i}`}>Strike</label>
              <select
                id={`k${i}`}
                value={l.strike}
                onChange={(e) => patch(i, { strike: Number(e.target.value) })}
              >
                {strikes[l.type].map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`l${i}`}>Lots</label>
              <input
                id={`l${i}`}
                type="number"
                min={1}
                max={1000}
                step={1}
                value={l.lots}
                onChange={(e) =>
                  patch(i, { lots: Math.max(1, Math.floor(Number(e.target.value) || 1)) })
                }
              />
            </div>
            <div>
              <label>LTP</label>
              <div style={{ padding: '8px 0' }}>₹{ltp(l)?.toFixed(2) ?? '—'}</div>
            </div>
            <button
              className="link"
              onClick={() => setLegs(legs.filter((_, j) => j !== i))}
              aria-label={`Remove leg ${i + 1}`}
            >
              Remove
            </button>
          </div>
        ))}
        <button className="secondary" onClick={addLeg} disabled={legs.length >= 4}>
          Add leg
        </button>
      </div>

      {error && (
        <div className="err" role="alert">
          {error}
        </div>
      )}
      {note && <p className="pos">{note}</p>}
      <div className="row">
        <div style={{ flex: '2 1 240px' }}>
          <label htmlFor="nm">Strategy name</label>
          <input
            id="nm"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Weekly iron condor"
          />
        </div>
        <button
          className="secondary"
          disabled={busy || legs.length === 0}
          onClick={() => void save()}
        >
          Save strategy
        </button>
        <button disabled={busy || legs.length === 0} onClick={() => void analyse()}>
          {busy ? 'Working…' : 'Analyse'}
        </button>
      </div>
    </>
  );
}

export default function BuilderPage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Builder />
    </Suspense>
  );
}
