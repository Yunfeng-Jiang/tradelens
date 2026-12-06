import type { IncomingMessage } from 'node:http';

export function getAgentToken(): string | undefined {
  const t = process.env.AGENT_TOKEN?.trim();
  return t ? t : undefined;
}

export function extractBearer(req: IncomingMessage): string | undefined {
  const h = req.headers.authorization;
  if (!h) return undefined;
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m?.[1]?.trim();
}

/**
 * Agent API auth. When AGENT_TOKEN is unset, local unauthenticated access is allowed
 * (server binds to 127.0.0.1 only). Browser UI routes use /api/ui/* without the token.
 */
export function requireAgentAuth(req: IncomingMessage): { ok: true } | { ok: false; status: number; error: string } {
  const expected = getAgentToken();
  if (!expected) return { ok: true };
  const got = extractBearer(req);
  if (got && got === expected) return { ok: true };
  return { ok: false, status: 401, error: 'Unauthorized: Bearer AGENT_TOKEN required' };
}
