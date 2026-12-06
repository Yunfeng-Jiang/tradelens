#!/usr/bin/env node
/**
 * Demo agent client for TradeLens.
 * Usage: node examples/agent-client.mjs [baseUrl]
 * Default baseUrl: http://127.0.0.1:5173
 * Optional env: AGENT_TOKEN
 */

const base = process.argv[2] || 'http://127.0.0.1:5173';
const token = process.env.AGENT_TOKEN?.trim();

const headers = {
  'Content-Type': 'application/json',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function main() {
  console.log(`TradeLens agent → ${base}`);

  const ctxRes = await fetch(`${base}/api/v1/context`, { headers });
  if (!ctxRes.ok) {
    console.error('context failed', ctxRes.status, await ctxRes.text());
    process.exit(1);
  }
  const ctx = await ctxRes.json();
  const symbol = ctx.context?.symbol || 'BTC';
  const timeframe = ctx.context?.timeframe || '1h';
  const last = ctx.context?.lastClose;
  console.log('context', { symbol, timeframe, lastClose: last, source: ctx.context?.source });

  const price = typeof last === 'number' ? last * 0.98 : 100;
  const annRes = await fetch(`${base}/api/v1/annotations`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      symbol,
      timeframe,
      kind: 'horizontal',
      price,
      label: 'Agent demo support',
      color: '#3dd6c6',
    }),
  });
  console.log('annotation', annRes.status, await annRes.json());

  const noteRes = await fetch(`${base}/api/v1/analysis`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      symbol,
      timeframe,
      title: 'Agent demo note',
      body: `Example analysis from agent-client.mjs at ${new Date().toISOString()}. Horizontal level near ${price}.`,
      tags: ['demo', 'agent-client'],
    }),
  });
  console.log('analysis', noteRes.status, await noteRes.json());
  console.log('Done — check the Agents panel / chart in the UI.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
