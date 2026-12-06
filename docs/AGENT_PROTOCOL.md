# TradeLens Agent Protocol

Agents can inspect the active chart context and push drawings / analysis notes.
The server listens on `127.0.0.1` only. Annotations and notes are **in-memory** and cleared on restart.

## Auth

- If `AGENT_TOKEN` is **unset**: local unauthenticated access is allowed.
- If `AGENT_TOKEN` is **set**: agent routes require header  
  `Authorization: Bearer <AGENT_TOKEN>`  
  (WebSocket messages may also include `"token": "<AGENT_TOKEN>"`.)

The browser UI uses `/api/ui/*` and does **not** need the agent token.

## HTTP

Base URL: `http://127.0.0.1:5173`

### `GET /api/v1/context`

Returns the latest UI chart context (updated when the user changes symbol/timeframe).

```json
{
  "ok": true,
  "context": {
    "symbol": "BTC",
    "timeframe": "1h",
    "visibleRange": { "from": 1710000000, "to": 1710100000 },
    "candles": [{ "time": 1710000000, "open": 1, "high": 2, "low": 0.5, "close": 1.5, "volume": 100 }],
    "source": "synthetic",
    "lastClose": 1.5
  },
  "annotations": [],
  "notes": []
}
```

### `POST /api/v1/annotations`

Draw onto the chart.

**Horizontal**

```json
{
  "symbol": "BTC",
  "timeframe": "1h",
  "kind": "horizontal",
  "price": 65000,
  "label": "Support",
  "color": "#f0b429"
}
```

**Trendline**

```json
{
  "symbol": "BTC",
  "kind": "trendline",
  "points": [
    { "time": 1710000000, "price": 64000 },
    { "time": 1710100000, "price": 66000 }
  ],
  "color": "#c084fc"
}
```

**Marker / text**

```json
{
  "symbol": "ETH",
  "kind": "marker",
  "time": 1710000000,
  "position": "aboveBar",
  "shape": "arrowUp",
  "text": "Breakout",
  "color": "#3dd6c6"
}
```

```json
{
  "symbol": "ETH",
  "kind": "text",
  "time": 1710000000,
  "price": 3400,
  "text": "Watch zone",
  "color": "#7dd3fc"
}
```

Response: `201` with `{ "ok": true, "annotation": { ... } }`.  
Malformed bodies → `400`. Unauthorized → `401`.

### `POST /api/v1/analysis`

```json
{
  "symbol": "BTC",
  "timeframe": "1h",
  "title": "Desk sync",
  "body": "Agent observation…",
  "tags": ["agent", "demo"]
}
```

Response: `201` with `{ "ok": true, "note": { ... } }`.

## WebSocket `ws://127.0.0.1:5173/ws`

Client → server:

| type | payload |
|------|---------|
| `get_context` | optional `{ }` |
| `post_annotation` | same JSON as HTTP annotation body |
| `post_analysis` | same JSON as HTTP analysis body |

Optional top-level `"token"` when `AGENT_TOKEN` is set.

Server → client:

| type | meaning |
|------|---------|
| `hello` | welcome + current context |
| `context` | response to `get_context` |
| `annotation` | broadcast when any annotation is added |
| `analysis` | broadcast when any note is added |
| `annotation_ack` / `analysis_ack` | ack to sender |
| `error` | `{ "error": "…" }` |

## Example

```bash
node examples/agent-client.mjs
```
