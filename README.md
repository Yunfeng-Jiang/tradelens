# TradeLens

Open-source **charting workbench** for desk-style market research: multi-symbol candles, indicators, drawings, a local heuristic **Desk** memo, a news **Brief**, and an **Agents** HTTP/WebSocket protocol so third-party bots can read context and post annotations.

Charts are rendered with [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0). TradeLens itself is MIT-licensed original UI — not a TradingView product clone.

> **Not trading advice. TradeLens does not place orders or connect to a broker.**

## Features

- **9 symbols**: BTC, ETH, SOL, EURUSD, GBPUSD, USDJPY, Gold (XAUUSD), S&P 500 (SPX), Nasdaq 100 (NDX)
- **Timeframes**: 1m, 5m, 15m, 1h, 4h, 1D
- Candle or close-line chart; Volume, SMA20/50, EMA21, RSI, MACD
- Drawing tools: horizontal level, trendline, text markers (UI + agent)
- **Desk**: local research memo (trend, levels, momentum, volatility, invalidation)
- **Brief**: fictional demo headlines by default; optional NewsAPI
- **Agents**: `GET /api/v1/context`, `POST /api/v1/annotations`, `POST /api/v1/analysis`, plus `/ws`

## Quick start

```bash
cd tradelens
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). No API keys required.

```bash
npm test          # unit + protocol tests
npm run build     # typecheck + production bundle
npm start         # build then serve production on 127.0.0.1:5173
```

Example agent client (with the dev server running):

```bash
node examples/agent-client.mjs
```

## Optional environment

Copy `.env.example` to `.env`:

| Variable | Effect |
|----------|--------|
| `OPENAI_API_KEY` | Rewrite Desk **prose** only; levels stay local |
| `NEWSAPI_KEY` | Live Brief headlines (falls back to demo on failure) |
| `AGENT_TOKEN` | Require `Authorization: Bearer …` on agent API/WS |
| `PORT` | Default `5173` (always binds `127.0.0.1`) |

## Market data

- **Crypto** (BTC/ETH/SOL): tries Binance public klines, then Coinbase, then synthetic
- **FX / gold / indices**: synthetic only
- Synthetic series share one hourly path so daily close matches the last hourly close
- The UI shows a **synthetic demo feed** badge when applicable

Public exchange candles may be delayed or blocked by network/CORS from some environments — TradeLens falls back automatically.

## Agent protocol

See [docs/AGENT_PROTOCOL.md](docs/AGENT_PROTOCOL.md). Annotations and analysis notes are **in-memory only** and disappear when the process restarts.

## Limitations

- No order entry, portfolio, or brokerage integration
- Agent state is ephemeral (memory)
- Live crypto depends on public APIs being reachable
- Desk OpenAI mode needs a key and only rewrites prose
- Designed for local desktop (~1280px); not a full mobile trading app

## License & attribution

- **TradeLens**: MIT © 2026 姜云峰 (Yunfeng-Jiang)
- **Lightweight Charts**: Copyright TradingView, Inc., [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)

---

### 中文简介

TradeLens 是一个开源图表工作台：K 线 / 折线、指标与画线、本地启发式研究备忘（Desk）、新闻 Brief，以及给第三方 Agent 用的 HTTP / WebSocket 协议。图表引擎使用 TradingView 官方开源的 Lightweight Charts（Apache-2.0）。**不提供下单，不构成投资建议。** 本地运行：`npm install && npm run dev`，打开 http://127.0.0.1:5173 ，默认无需任何密钥。
