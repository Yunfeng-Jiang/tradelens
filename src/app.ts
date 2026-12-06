import { SYMBOLS, SYMBOL_MAP } from '../shared/symbols';
import type {
  AnalysisNote,
  Annotation,
  Candle,
  IndicatorId,
  SymbolId,
  Timeframe,
} from '../shared/types';
import { TIMEFRAMES } from '../shared/types';
import {
  fetchAnnotations,
  fetchCandles,
  fetchDesk,
  fetchNews,
  fetchNotes,
  fetchWatchlist,
  postUiAnnotation,
  pushContext,
} from './api-client';
import { ChartView } from './chart-view';
import { createInitialState } from './state';

export async function createApp() {
  const state = createInitialState();
  const watchlistEl = document.getElementById('watchlist-body')!;
  const toolbarEl = document.getElementById('toolbar')!;
  const chartEl = document.getElementById('chart')!;
  const hintEl = document.getElementById('chart-overlay-hint')!;
  const feedBadge = document.getElementById('feed-badge')!;
  const deskEl = document.getElementById('panel-desk')!;
  const briefEl = document.getElementById('panel-brief')!;
  const agentsEl = document.getElementById('panel-agents')!;

  let candles: Candle[] = [];
  let annotations: Annotation[] = [];
  let notes: AnalysisNote[] = [];
  let newsTopic = 'all';

  const chart = new ChartView(chartEl, {
    onClick: async (time, price) => {
      if (state.drawMode === 'none') return;
      if (state.drawMode === 'horizontal') {
        await postUiAnnotation({
          symbol: state.symbol,
          timeframe: state.timeframe,
          kind: 'horizontal',
          price,
          label: `H ${price.toFixed(2)}`,
          color: '#f0b429',
        });
        state.drawMode = 'none';
        renderToolbar();
        await refreshAnnotations();
        return;
      }
      if (state.drawMode === 'text') {
        const text = window.prompt('Annotation text', 'Note');
        if (!text) {
          state.drawMode = 'none';
          renderToolbar();
          return;
        }
        await postUiAnnotation({
          symbol: state.symbol,
          timeframe: state.timeframe,
          kind: 'text',
          time,
          price,
          text,
          color: '#7dd3fc',
        });
        state.drawMode = 'none';
        renderToolbar();
        await refreshAnnotations();
        return;
      }
      if (state.drawMode === 'trendline') {
        if (!state.trendDraft) {
          state.trendDraft = { time, price };
          hintEl.textContent = 'Trendline: click second point';
          return;
        }
        await postUiAnnotation({
          symbol: state.symbol,
          timeframe: state.timeframe,
          kind: 'trendline',
          points: [state.trendDraft, { time, price }],
          color: '#c084fc',
          label: 'Trend',
        });
        state.trendDraft = null;
        state.drawMode = 'none';
        hintEl.textContent = '';
        renderToolbar();
        await refreshAnnotations();
      }
    },
  });

  // Tabs
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = (btn as HTMLElement).dataset.tab!;
      document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`panel-${tab}`)?.classList.add('active');
    });
  });

  function renderToolbar() {
    const ind: { id: IndicatorId; label: string }[] = [
      { id: 'volume', label: 'Vol' },
      { id: 'sma20', label: 'SMA20' },
      { id: 'sma50', label: 'SMA50' },
      { id: 'ema21', label: 'EMA21' },
      { id: 'rsi', label: 'RSI' },
      { id: 'macd', label: 'MACD' },
    ];

    toolbarEl.innerHTML = `
      <div class="tool-group">
        <span class="tool-label">Symbol</span>
        <strong style="font-family:var(--mono)">${state.symbol}</strong>
        <span style="color:var(--text-faint)">${SYMBOL_MAP[state.symbol].displayName}</span>
      </div>
      <div class="tool-group">
        <span class="tool-label">TF</span>
        ${TIMEFRAMES.map(
          (tf) =>
            `<button type="button" class="btn tf ${state.timeframe === tf ? 'active' : ''}" data-tf="${tf}">${tf}</button>`,
        ).join('')}
      </div>
      <div class="tool-group">
        <span class="tool-label">Chart</span>
        <button type="button" class="btn ctype ${state.chartType === 'candle' ? 'active' : ''}" data-ctype="candle">Candle</button>
        <button type="button" class="btn ctype ${state.chartType === 'line' ? 'active' : ''}" data-ctype="line">Line</button>
      </div>
      <div class="tool-group">
        <span class="tool-label">Ind</span>
        ${ind
          .map(
            (i) =>
              `<button type="button" class="btn ind ${state.indicators.has(i.id) ? 'active' : ''}" data-ind="${i.id}">${i.label}</button>`,
          )
          .join('')}
      </div>
      <div class="tool-group">
        <span class="tool-label">Draw</span>
        <button type="button" class="btn draw ${state.drawMode === 'horizontal' ? 'active' : ''}" data-draw="horizontal">H-Line</button>
        <button type="button" class="btn draw ${state.drawMode === 'trendline' ? 'active' : ''}" data-draw="trendline">Trend</button>
        <button type="button" class="btn draw ${state.drawMode === 'text' ? 'active' : ''}" data-draw="text">Text</button>
      </div>
    `;

    toolbarEl.querySelectorAll('.tf').forEach((el) => {
      el.addEventListener('click', async () => {
        state.timeframe = (el as HTMLElement).dataset.tf as Timeframe;
        await reloadSeries();
        renderToolbar();
      });
    });
    toolbarEl.querySelectorAll('.ctype').forEach((el) => {
      el.addEventListener('click', () => {
        state.chartType = (el as HTMLElement).dataset.ctype as 'candle' | 'line';
        chart.setChartType(state.chartType);
        chart.applyAnnotations(annotations);
        renderToolbar();
      });
    });
    toolbarEl.querySelectorAll('.ind').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.ind as IndicatorId;
        if (state.indicators.has(id)) state.indicators.delete(id);
        else state.indicators.add(id);
        chart.setIndicators(state.indicators);
        chart.applyAnnotations(annotations);
        renderToolbar();
      });
    });
    toolbarEl.querySelectorAll('.draw').forEach((el) => {
      el.addEventListener('click', () => {
        const mode = (el as HTMLElement).dataset.draw as typeof state.drawMode;
        state.drawMode = state.drawMode === mode ? 'none' : mode;
        state.trendDraft = null;
        hintEl.textContent =
          state.drawMode === 'trendline'
            ? 'Trendline: click first point'
            : state.drawMode === 'horizontal'
              ? 'Click chart to place horizontal level'
              : state.drawMode === 'text'
                ? 'Click chart to place text'
                : '';
        renderToolbar();
      });
    });
  }

  function renderWatchlist(
    quotes: { symbol: SymbolId; price: number; changePct: number; source: string }[],
  ) {
    const byId = new Map(quotes.map((q) => [q.symbol, q]));
    watchlistEl.innerHTML = SYMBOLS.map((s) => {
      const q = byId.get(s.id);
      // Keep watchlist price consistent with chart when same symbol
      const price =
        s.id === state.symbol && candles.length
          ? candles[candles.length - 1]!.close
          : q?.price ?? 0;
      const chg = q?.changePct ?? 0;
      const chgCls = chg >= 0 ? 'up' : 'down';
      return `<div class="watch-item ${s.id === state.symbol ? 'active' : ''}" data-symbol="${s.id}">
        <div class="watch-sym">${s.id}</div>
        <div class="watch-price">${formatPrice(s.id, price)}</div>
        <div class="watch-name">${s.displayName}</div>
        <div class="watch-chg ${chgCls}">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</div>
      </div>`;
    }).join('');

    watchlistEl.querySelectorAll('.watch-item').forEach((el) => {
      el.addEventListener('click', async () => {
        state.symbol = (el as HTMLElement).dataset.symbol as SymbolId;
        await reloadSeries();
        renderToolbar();
      });
    });
  }

  function formatPrice(symbol: SymbolId, price: number): string {
    const d = SYMBOL_MAP[symbol].decimals;
    return price.toFixed(d);
  }

  async function refreshAnnotations() {
    annotations = await fetchAnnotations(state.symbol);
    chart.applyAnnotations(annotations);
    await refreshAgents();
  }

  async function refreshAgents() {
    notes = await fetchNotes(state.symbol);
    agentsEl.innerHTML = `
      <div class="agents-help">
        Third-party agents can read chart context and post annotations / analysis notes via
        <code>GET /api/v1/context</code>, <code>POST /api/v1/annotations</code>,
        <code>POST /api/v1/analysis</code>, or WebSocket <code>/ws</code>.
        See <code>docs/AGENT_PROTOCOL.md</code>. Notes are in-memory only.
      </div>
      <div class="panel-title" style="padding-left:0">Annotations (${annotations.length})</div>
      ${
        annotations.length === 0
          ? '<div class="empty">No annotations yet. Draw on the chart or use the example agent client.</div>'
          : annotations
              .slice()
              .reverse()
              .map(
                (a) => `<div class="note-card">
            <div class="title">${a.kind}${a.label ? ` — ${a.label}` : ''}</div>
            <div class="meta">${a.source} · ${new Date(a.createdAt).toLocaleString()}</div>
          </div>`,
              )
              .join('')
      }
      <div class="panel-title" style="padding-left:0">Analysis notes (${notes.length})</div>
      ${
        notes.length === 0
          ? '<div class="empty">No agent notes yet.</div>'
          : notes
              .slice()
              .reverse()
              .map(
                (n) => `<div class="note-card">
            <div class="title">${escapeHtml(n.title)}</div>
            <div class="body">${escapeHtml(n.body)}</div>
            <div class="meta">${n.source} · ${new Date(n.createdAt).toLocaleString()}</div>
          </div>`,
              )
              .join('')
      }
    `;
  }

  async function refreshDesk() {
    deskEl.innerHTML = `<div class="empty">Loading desk memo…</div>`;
    try {
      const { memo } = await fetchDesk(state.symbol, state.timeframe);
      deskEl.innerHTML = `
        <div class="memo-block">
          <h3>${memo.symbol} · ${memo.timeframe}</h3>
          <div class="memo-meta">${memo.mode === 'local' ? 'Local heuristics' : 'Local levels + OpenAI prose'} · ${new Date(memo.generatedAt).toLocaleString()}</div>
          <div class="memo-section"><div class="label">Trend</div><div>${escapeHtml(memo.trend)}</div></div>
          <div class="memo-section"><div class="label">Momentum</div><div>${escapeHtml(memo.momentum)}</div></div>
          <div class="memo-section"><div class="label">Volatility</div><div>${escapeHtml(memo.volatility)}</div></div>
          <div class="memo-section"><div class="label">Key levels</div>
            <div class="levels">Support: ${memo.keyLevels.support.map((x) => x.toFixed(2)).join(', ') || 'n/a'}<br/>
            Resistance: ${memo.keyLevels.resistance.map((x) => x.toFixed(2)).join(', ') || 'n/a'}</div>
          </div>
          <div class="memo-section"><div class="label">Invalidation</div><div>${escapeHtml(memo.invalidation)}</div></div>
          <div class="memo-section"><div class="label">Memo</div><div>${escapeHtml(memo.prose)}</div></div>
          <div class="disclaimer">${escapeHtml(memo.disclaimer)}</div>
        </div>`;
    } catch (e) {
      deskEl.innerHTML = `<div class="empty">Desk error: ${escapeHtml(String(e))}</div>`;
    }
  }

  async function refreshBrief() {
    briefEl.innerHTML = `<div class="empty">Loading brief…</div>`;
    try {
      const { items, mode } = await fetchNews(newsTopic);
      briefEl.innerHTML = `
        ${
          mode === 'demo'
            ? `<div class="news-banner">Demo headlines — fictional sample copy for UI testing. Set NEWSAPI_KEY for live NewsAPI results.</div>`
            : `<div class="news-banner" style="background:#10241c;border-color:#1f6f68;color:var(--accent)">Live NewsAPI headlines</div>`
        }
        <div class="news-filters">
          ${['all', 'crypto', 'macro', 'markets', 'general']
            .map(
              (t) =>
                `<button type="button" class="btn news-topic ${newsTopic === t ? 'active' : ''}" data-topic="${t}">${t}</button>`,
            )
            .join('')}
        </div>
        ${items
          .map(
            (n) => `<article class="news-item">
            <div class="title">${escapeHtml(n.title)}${n.fictional ? '<span class="fiction-tag">fictional demo</span>' : ''}</div>
            <div>${escapeHtml(n.summary)}</div>
            <div class="meta">${escapeHtml(n.source)} · ${escapeHtml(n.topic)} · ${new Date(n.publishedAt).toLocaleString()}</div>
          </article>`,
          )
          .join('')}`;
      briefEl.querySelectorAll('.news-topic').forEach((el) => {
        el.addEventListener('click', async () => {
          newsTopic = (el as HTMLElement).dataset.topic ?? 'all';
          await refreshBrief();
        });
      });
    } catch (e) {
      briefEl.innerHTML = `<div class="empty">Brief error: ${escapeHtml(String(e))}</div>`;
    }
  }

  async function reloadSeries() {
    hintEl.textContent = state.drawMode !== 'none' ? hintEl.textContent : '';
    const series = await fetchCandles(state.symbol, state.timeframe);
    candles = series.candles;
    state.feedSource = series.source;
    feedBadge.textContent = series.source === 'synthetic' ? 'synthetic demo feed' : series.source;
    feedBadge.className =
      series.source === 'synthetic' ? 'badge badge-warn' : 'badge badge-ok';

    chart.setChartType(state.chartType);
    chart.setIndicators(state.indicators);
    chart.setData(candles);

    await pushContext({
      symbol: state.symbol,
      timeframe: state.timeframe,
      visibleRange:
        candles.length > 0
          ? { from: candles[0]!.time, to: candles[candles.length - 1]!.time }
          : null,
      candles: candles.slice(-80),
      source: series.source,
      lastClose: candles[candles.length - 1]?.close ?? null,
    });

    const quotes = await fetchWatchlist();
    // Align active symbol quote with chart last close
    renderWatchlist(quotes);
    await refreshAnnotations();
    await refreshDesk();
  }

  function connectWs() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.addEventListener('message', async (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as { type: string; payload: unknown };
        if (msg.type === 'annotation' || msg.type === 'analysis') {
          await refreshAnnotations();
          if (msg.type === 'analysis') await refreshAgents();
        }
      } catch {
        // ignore
      }
    });
    ws.addEventListener('close', () => {
      setTimeout(connectWs, 2000);
    });
  }

  function escapeHtml(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  renderToolbar();
  await reloadSeries();
  await refreshBrief();
  connectWs();

  // Refresh watchlist periodically
  setInterval(async () => {
    try {
      const quotes = await fetchWatchlist();
      renderWatchlist(quotes);
    } catch {
      // ignore
    }
  }, 60_000);
}
