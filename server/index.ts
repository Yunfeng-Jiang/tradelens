import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { handleApi, type BroadcastFn } from './api.js';
import { requireAgentAuth, getAgentToken } from './auth.js';
import { store } from './store.js';
import { validateAnalysisBody, validateAnnotationBody } from './validate.js';
import type { AnalysisNote, Annotation } from '../shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// Load .env if present (no secrets committed)
try {
  const envPath = path.join(root, '.env');
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/.exec(line);
      if (!m) continue;
      const key = m[1]!;
      let val = m[2] ?? '';
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] == null) process.env[key] = val;
    }
  }
} catch {
  // ignore
}

const PORT = Number(process.env.PORT || 5173);
const HOST = '127.0.0.1';
const isProd = process.env.NODE_ENV === 'production';

const sockets = new Set<WebSocket>();

const broadcast: BroadcastFn = (event, payload) => {
  const msg = JSON.stringify({ type: event, payload });
  for (const ws of sockets) {
    if (ws.readyState === ws.OPEN) ws.send(msg);
  }
};

async function createServer() {
  let vite: Awaited<ReturnType<typeof import('vite')['createServer']>> | null = null;

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      root,
      server: { middlewareMode: true, hmr: { server: undefined } },
      appType: 'custom',
    });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host ?? `${HOST}:${PORT}`;
      const url = new URL(req.url ?? '/', `http://${host}`);

      if (url.pathname.startsWith('/api/')) {
        const handled = await handleApi(req, res, url, broadcast);
        if (handled) return;
      }

      if (isProd) {
        await serveStatic(req, res, url.pathname);
        return;
      }

      // Vite middleware
      vite!.middlewares(req, res, async () => {
        try {
          const indexPath = path.join(root, 'index.html');
          let html = fs.readFileSync(indexPath, 'utf8');
          html = await vite!.transformIndexHtml(url.pathname, html);
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(html);
        } catch (e) {
          vite!.ssrFixStacktrace(e as Error);
          res.writeHead(500, { 'Content-Type': 'text/plain' });
          res.end(String(e));
        }
      });
    } catch (err) {
      console.error(err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
      }
      res.end(JSON.stringify({ ok: false, error: 'Internal error' }));
    }
  });

  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    sockets.add(ws);
    ws.send(
      JSON.stringify({
        type: 'hello',
        payload: {
          service: 'tradelens',
          agentAuthRequired: Boolean(getAgentToken()),
          context: store.context,
        },
      }),
    );

    ws.on('message', (data) => {
      let msg: { type?: string; payload?: unknown; token?: string };
      try {
        msg = JSON.parse(String(data)) as typeof msg;
      } catch {
        ws.send(JSON.stringify({ type: 'error', payload: { error: 'Invalid JSON' } }));
        return;
      }

      const fakeReq = {
        headers: {
          authorization: msg.token
            ? `Bearer ${msg.token}`
            : req.headers.authorization,
        },
      } as import('node:http').IncomingMessage;

      if (msg.type === 'get_context') {
        const auth = requireAgentAuth(fakeReq);
        if (!auth.ok) {
          ws.send(JSON.stringify({ type: 'error', payload: { error: auth.error } }));
          return;
        }
        ws.send(
          JSON.stringify({
            type: 'context',
            payload: {
              context: store.context,
              annotations: store.listAnnotations(store.context.symbol),
              notes: store.listNotes(store.context.symbol),
            },
          }),
        );
        return;
      }

      if (msg.type === 'post_annotation') {
        const auth = requireAgentAuth(fakeReq);
        if (!auth.ok) {
          ws.send(JSON.stringify({ type: 'error', payload: { error: auth.error } }));
          return;
        }
        const v = validateAnnotationBody(msg.payload);
        if (!v.ok) {
          ws.send(JSON.stringify({ type: 'error', payload: { error: v.error } }));
          return;
        }
        const annotation = store.addAnnotation(
          v.value as Omit<Annotation, 'id' | 'createdAt'>,
        );
        broadcast('annotation', annotation);
        ws.send(JSON.stringify({ type: 'annotation_ack', payload: annotation }));
        return;
      }

      if (msg.type === 'post_analysis') {
        const auth = requireAgentAuth(fakeReq);
        if (!auth.ok) {
          ws.send(JSON.stringify({ type: 'error', payload: { error: auth.error } }));
          return;
        }
        const v = validateAnalysisBody(msg.payload);
        if (!v.ok) {
          ws.send(JSON.stringify({ type: 'error', payload: { error: v.error } }));
          return;
        }
        const note = store.addNote(v.value as Omit<AnalysisNote, 'id' | 'createdAt'>);
        broadcast('analysis', note);
        ws.send(JSON.stringify({ type: 'analysis_ack', payload: note }));
        return;
      }

      ws.send(JSON.stringify({ type: 'error', payload: { error: `Unknown type ${msg.type}` } }));
    });

    ws.on('close', () => sockets.delete(ws));
  });

  server.listen(PORT, HOST, () => {
    console.log(`TradeLens listening on http://${HOST}:${PORT}`);
    console.log(`WebSocket at ws://${HOST}:${PORT}/ws`);
  });
}

async function serveStatic(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  pathname: string,
) {
  const dist = path.join(root, 'dist');
  let filePath = path.join(dist, pathname === '/' ? '/index.html' : pathname);
  if (!filePath.startsWith(dist)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(dist, 'index.html');
  }
  const ext = path.extname(filePath);
  const types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
    '.png': 'image/png',
    '.map': 'application/json',
  };
  res.writeHead(200, { 'Content-Type': types[ext] ?? 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

createServer().catch((err) => {
  console.error('Failed to start TradeLens:', err);
  process.exit(1);
});
