import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import { handleApi } from '../server/api';
import { store } from '../server/store';

function withServer(
  handler: (
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ) => void | Promise<void>,
): Promise<{ url: string; close: () => Promise<void> }> {
  const server = http.createServer((req, res) => {
    void handler(req, res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('no address');
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((r, j) => server.close((e) => (e ? j(e) : r()))),
      });
    });
  });
}

async function mountApi() {
  const broadcast = () => {};
  return withServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const handled = await handleApi(req, res, url, broadcast);
    if (!handled) {
      res.writeHead(404).end('nope');
    }
  });
}

describe('HTTP protocol', () => {
  beforeEach(() => {
    store.clear();
    delete process.env.AGENT_TOKEN;
  });

  afterEach(() => {
    delete process.env.AGENT_TOKEN;
  });

  it('GET /api/v1/context works without token by default', async () => {
    const { url, close } = await mountApi();
    try {
      const res = await fetch(`${url}/api/v1/context`);
      expect(res.status).toBe(200);
      const data = (await res.json()) as { ok: boolean; context: { symbol: string } };
      expect(data.ok).toBe(true);
      expect(data.context.symbol).toBeTruthy();
    } finally {
      await close();
    }
  });

  it('POST annotation and analysis', async () => {
    const { url, close } = await mountApi();
    try {
      const a = await fetch(`${url}/api/v1/annotations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'BTC', kind: 'horizontal', price: 12345 }),
      });
      expect(a.status).toBe(201);
      const aBody = (await a.json()) as { ok: boolean; annotation: { price: number } };
      expect(aBody.annotation.price).toBe(12345);

      const n = await fetch(`${url}/api/v1/analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: 'BTC',
          title: 'Test note',
          body: 'Agent says hello',
        }),
      });
      expect(n.status).toBe(201);
      const ctx = await fetch(`${url}/api/v1/context`);
      const ctxBody = (await ctx.json()) as {
        annotations: unknown[];
        notes: unknown[];
      };
      expect(ctxBody.annotations.length).toBe(1);
      expect(ctxBody.notes.length).toBe(1);
    } finally {
      await close();
    }
  });

  it('rejects unauthenticated agent access when AGENT_TOKEN set', async () => {
    process.env.AGENT_TOKEN = 'secret-token';
    const { url, close } = await mountApi();
    try {
      const ctx = await fetch(`${url}/api/v1/context`);
      expect(ctx.status).toBe(401);

      const post = await fetch(`${url}/api/v1/annotations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'BTC', kind: 'horizontal', price: 1 }),
      });
      expect(post.status).toBe(401);

      const ok = await fetch(`${url}/api/v1/context`, {
        headers: { Authorization: 'Bearer secret-token' },
      });
      expect(ok.status).toBe(200);
    } finally {
      await close();
    }
  });

  it('UI candles endpoint returns series', async () => {
    const { url, close } = await mountApi();
    try {
      const res = await fetch(`${url}/api/ui/candles?symbol=EURUSD&timeframe=1h`);
      expect(res.status).toBe(200);
      const data = (await res.json()) as {
        ok: boolean;
        source: string;
        candles: unknown[];
      };
      expect(data.ok).toBe(true);
      expect(data.source).toBe('synthetic');
      expect(data.candles.length).toBeGreaterThan(10);
    } finally {
      await close();
    }
  });

  it('rejects malformed annotation with 400', async () => {
    const { url, close } = await mountApi();
    try {
      const res = await fetch(`${url}/api/v1/annotations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: 'BTC', kind: 'horizontal' }),
      });
      expect(res.status).toBe(400);
    } finally {
      await close();
    }
  });
});
