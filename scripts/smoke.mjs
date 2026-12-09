import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const BASE = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

async function req(p, { method = 'GET', body, token } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function waitForHealth(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await req('/health');
      if (r.status === 200 && r.data?.status === 'ok') return;
    } catch {
      // retry until timeout
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`API did not become healthy at ${BASE}/health within ${timeoutMs}ms`);
}

async function main() {
  console.log(`Smoke testing OptionLens API at ${BASE}...`);
  await waitForHealth();
  console.log('1. /health ok');

  const demo = await req('/auth/login', {
    method: 'POST',
    body: { email: 'demo@optionlens.dev', password: 'Demo@12345' },
  });
  assert.equal(demo.status, 200, `Demo login failed: ${JSON.stringify(demo)}`);
  assert.ok(demo.data.token, 'Demo login missing token');
  const tokenA = demo.data.token;
  console.log('2. Demo login ok');

  const emailB = `smoke-${Date.now()}@optionlens.dev`;
  const signupB = await req('/auth/signup', {
    method: 'POST',
    body: { email: emailB, password: 'SmokeTest@123' },
  });
  assert.equal(signupB.status, 201, `Signup failed: ${JSON.stringify(signupB)}`);
  const tokenB = signupB.data.token;
  console.log(`3. Signup second user (${emailB}) ok`);

  const csvPath = path.resolve(process.cwd(), 'sample', 'nifty_chain.csv');
  const csv = fs.readFileSync(csvPath, 'utf8');
  const upload = await req('/chains', {
    method: 'POST',
    token: tokenA,
    body: { csv, spot: 24000, lotSize: 75, snapshotTime: '2026-12-08T10:00' },
  });
  assert.equal(upload.status, 201, `Chain upload failed: ${JSON.stringify(upload)}`);
  const chainId = upload.data.id;
  assert.ok(chainId, 'Missing chainId');
  console.log(`4. Sample CSV upload ok (chainId=${chainId}, rows=${upload.data.rowCount})`);

  const badCsv = [
    'symbol,expiry,strike,type,ltp,bid,ask,oi',
    'NIFTY,2026-12-29,24000,CE,100,105,101,100', // bid > ask
    'NIFTY,2026-12-29,24100,CE,-10,1,2,100', // negative price
    'NIFTY,2026-12-29,24200,PE,50,49,51,100',
    'NIFTY,2026-12-29,24200,PE,50,49,51,100', // duplicate strike+type
  ].join('\n');
  const badUpload = await req('/chains', {
    method: 'POST',
    token: tokenA,
    body: { csv: badCsv, spot: 24000, lotSize: 75, snapshotTime: '2026-12-08T10:00' },
  });
  assert.equal(badUpload.status, 400, `Expected 400 on bad CSV, got ${badUpload.status}`);
  assert.ok(Array.isArray(badUpload.data.errors) && badUpload.data.errors.length >= 3, 'Expected row-level errors');
  console.log(`5. Bad CSV rejected with 400 and ${badUpload.data.errors.length} row errors ok`);

  const condorLegs = [
    { side: 'BUY', type: 'PE', strike: 23600, lots: 1 },
    { side: 'SELL', type: 'PE', strike: 23800, lots: 1 },
    { side: 'SELL', type: 'CE', strike: 24200, lots: 1 },
    { side: 'BUY', type: 'CE', strike: 24400, lots: 1 },
  ];
  const condor = await req('/analysis', {
    method: 'POST',
    token: tokenA,
    body: { chainId, legs: condorLegs },
  });
  assert.equal(condor.status, 200, `Condor analysis failed: ${JSON.stringify(condor)}`);
  assert.equal(condor.data.result.maxProfit, 10481.25);
  assert.equal(condor.data.result.maxLoss, 4518.75);
  assert.deepEqual(condor.data.result.breakevens, [23660.25, 24339.75]);
  console.log('6. Iron condor analysis numbers verified (10481.25 / 4518.75 / [23660.25, 24339.75])');

  const straddle = await req('/analysis', {
    method: 'POST',
    token: tokenA,
    body: {
      chainId,
      legs: [
        { side: 'SELL', type: 'CE', strike: 24000, lots: 1 },
        { side: 'SELL', type: 'PE', strike: 24000, lots: 1 },
      ],
    },
  });
  assert.equal(straddle.status, 200, `Straddle analysis failed: ${JSON.stringify(straddle)}`);
  assert.equal(straddle.data.result.maxLoss, 'Unlimited');
  console.log('7. Short straddle maxLoss === "Unlimited" ok');

  const preview = await req('/analysis', {
    method: 'POST',
    token: tokenA,
    body: { chainId, legs: condorLegs, ivShift: 2, daysForward: 5, persist: false },
  });
  assert.equal(preview.status, 200, `Slider preview failed: ${JSON.stringify(preview)}`);
  assert.equal(preview.data.id, null);
  console.log('8. Slider preview (persist:false) ok');

  const saved = await req('/strategies', {
    method: 'POST',
    token: tokenA,
    body: { name: 'Smoke Condor', chainId, legs: condorLegs },
  });
  assert.equal(saved.status, 201, `Strategy save failed: ${JSON.stringify(saved)}`);
  const stratId = saved.data.id;

  const list = await req('/strategies', { token: tokenA });
  assert.equal(list.status, 200);
  assert.ok(list.data.some((s) => s.id === stratId), 'Saved strategy not found in list');

  // Isolation checks: User B must receive 404 for User A's resources
  const isoChain = await req(`/chains/${chainId}`, { token: tokenB });
  assert.equal(isoChain.status, 404, `Expected 404 on cross-user chain read, got ${isoChain.status}`);
  const isoResult = await req(`/analysis/${condor.data.id}`, { token: tokenB });
  assert.equal(isoResult.status, 404, `Expected 404 on cross-user result read, got ${isoResult.status}`);
  const isoStrat = await req(`/strategies/${stratId}`, { token: tokenB });
  assert.equal(isoStrat.status, 404, `Expected 404 on cross-user strategy read, got ${isoStrat.status}`);
  const isoDel = await req(`/strategies/${stratId}`, { method: 'DELETE', token: tokenB });
  assert.equal(isoDel.status, 404, `Expected 404 on cross-user strategy delete, got ${isoDel.status}`);
  console.log('9. User isolation (404 across chains, results, strategies) ok');

  const del = await req(`/strategies/${stratId}`, { method: 'DELETE', token: tokenA });
  assert.equal(del.status, 200);
  console.log('10. Strategy save/list/delete ok');

  const exp = await req('/explain', {
    method: 'POST',
    token: tokenA,
    body: { resultId: condor.data.id },
  });
  assert.equal(exp.status, 200, `Explain failed: ${JSON.stringify(exp)}`);
  assert.ok(typeof exp.data.text === 'string' && exp.data.text.length > 20, 'Explain returned empty text');
  console.log(`11. /explain ok (provider=${exp.data.provider}, fallback=${Boolean(exp.data.fallback)})`);

  console.log('\nALL SMOKE CHECKS PASSED');
}

main().catch((err) => {
  console.error('\nSMOKE TEST FAILED:', err);
  process.exit(1);
});
