import {
  createChart,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type MouseEventParams,
  ColorType,
  CrosshairMode,
  LineStyle,
} from 'lightweight-charts';
import { ema, macd, rsi, sma } from '../shared/indicators';
import type {
  Annotation,
  Candle,
  ChartType,
  IndicatorId,
  MarkerAnnotation,
} from '../shared/types';

export interface ChartViewCallbacks {
  onCrosshairPrice?: (price: number | null, time: number | null) => void;
  onClick?: (time: number, price: number) => void;
}

export class ChartView {
  private chart: IChartApi;
  private candleSeries: ISeriesApi<'Candlestick'> | null = null;
  private lineSeries: ISeriesApi<'Line'> | null = null;
  private volumeSeries: ISeriesApi<'Histogram'> | null = null;
  private overlaySeries: Map<string, ISeriesApi<'Line'>> = new Map();
  private rsiSeries: ISeriesApi<'Line'> | null = null;
  private macdSeries: ISeriesApi<'Histogram'> | null = null;
  private macdLine: ISeriesApi<'Line'> | null = null;
  private priceLines: IPriceLine[] = [];
  private trendLines: ISeriesApi<'Line'>[] = [];
  private candles: Candle[] = [];
  private chartType: ChartType = 'candle';
  private indicators = new Set<IndicatorId>();
  private container: HTMLElement;

  constructor(container: HTMLElement, private cb: ChartViewCallbacks = {}) {
    this.container = container;
    this.chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: '#0a0e13' },
        textColor: '#8fa3b8',
        fontFamily: "IBM Plex Sans, system-ui, sans-serif",
      },
      grid: {
        vertLines: { color: '#15202c' },
        horzLines: { color: '#15202c' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: '#1e2a38' },
      timeScale: { borderColor: '#1e2a38', timeVisible: true, secondsVisible: false },
      autoSize: true,
    });

    this.chart.subscribeClick((param: MouseEventParams) => {
      if (!param.point || param.time == null) return;
      const price = this.priceFromPoint(param);
      if (price == null) return;
      const time =
        typeof param.time === 'number'
          ? param.time
          : Math.floor(new Date(String(param.time)).getTime() / 1000);
      this.cb.onClick?.(time, price);
    });

    this.chart.subscribeCrosshairMove((param: MouseEventParams) => {
      if (!param.point || param.time == null) {
        this.cb.onCrosshairPrice?.(null, null);
        return;
      }
      const price = this.priceFromPoint(param);
      const time =
        typeof param.time === 'number'
          ? param.time
          : Math.floor(new Date(String(param.time)).getTime() / 1000);
      this.cb.onCrosshairPrice?.(price, time);
    });
  }

  private priceFromPoint(param: MouseEventParams): number | null {
    const series = this.candleSeries ?? this.lineSeries;
    if (!series || !param.point) return null;
    return series.coordinateToPrice(param.point.y);
  }

  setChartType(type: ChartType) {
    this.chartType = type;
    this.rebuildMainSeries();
    this.applyIndicators();
  }

  setIndicators(ids: Set<IndicatorId>) {
    this.indicators = new Set(ids);
    this.applyIndicators();
  }

  setData(candles: Candle[]) {
    this.candles = candles;
    this.rebuildMainSeries();
    this.applyIndicators();
    this.chart.timeScale().fitContent();
  }

  private rebuildMainSeries() {
    if (this.candleSeries) {
      this.chart.removeSeries(this.candleSeries);
      this.candleSeries = null;
    }
    if (this.lineSeries) {
      this.chart.removeSeries(this.lineSeries);
      this.lineSeries = null;
    }

    if (this.chartType === 'candle') {
      this.candleSeries = this.chart.addCandlestickSeries({
        upColor: '#3ecf8e',
        downColor: '#f07178',
        borderUpColor: '#3ecf8e',
        borderDownColor: '#f07178',
        wickUpColor: '#3ecf8e',
        wickDownColor: '#f07178',
      });
      this.candleSeries.setData(
        this.candles.map((c) => ({
          time: c.time as unknown as import('lightweight-charts').UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        })),
      );
    } else {
      this.lineSeries = this.chart.addLineSeries({
        color: '#3dd6c6',
        lineWidth: 2,
      });
      this.lineSeries.setData(
        this.candles.map((c) => ({
          time: c.time as unknown as import('lightweight-charts').UTCTimestamp,
          value: c.close,
        })),
      );
    }
  }

  private clearOverlays() {
    for (const s of this.overlaySeries.values()) this.chart.removeSeries(s);
    this.overlaySeries.clear();
    if (this.volumeSeries) {
      this.chart.removeSeries(this.volumeSeries);
      this.volumeSeries = null;
    }
    if (this.rsiSeries) {
      this.chart.removeSeries(this.rsiSeries);
      this.rsiSeries = null;
    }
    if (this.macdSeries) {
      this.chart.removeSeries(this.macdSeries);
      this.macdSeries = null;
    }
    if (this.macdLine) {
      this.chart.removeSeries(this.macdLine);
      this.macdLine = null;
    }
  }

  private applyIndicators() {
    this.clearOverlays();
    if (this.candles.length === 0) return;
    const closes = this.candles.map((c) => c.close);

    if (this.indicators.has('volume')) {
      this.volumeSeries = this.chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
      });
      this.chart.priceScale('volume').applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      this.volumeSeries.setData(
        this.candles.map((c) => ({
          time: c.time as unknown as import('lightweight-charts').UTCTimestamp,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(62,207,142,0.35)' : 'rgba(240,113,120,0.35)',
        })),
      );
    }

    const addMa = (id: string, values: (number | null)[], color: string) => {
      const series = this.chart.addLineSeries({
        color,
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      series.setData(
        this.candles
          .map((c, i) =>
            values[i] == null
              ? null
              : {
                  time: c.time as unknown as import('lightweight-charts').UTCTimestamp,
                  value: values[i]!,
                },
          )
          .filter((x): x is NonNullable<typeof x> => x != null),
      );
      this.overlaySeries.set(id, series);
    };

    if (this.indicators.has('sma20')) addMa('sma20', sma(closes, 20), '#f0b429');
    if (this.indicators.has('sma50')) addMa('sma50', sma(closes, 50), '#4d9fff');
    if (this.indicators.has('ema21')) addMa('ema21', ema(closes, 21), '#c084fc');

    if (this.indicators.has('rsi')) {
      const r = rsi(closes, 14);
      this.rsiSeries = this.chart.addLineSeries({
        color: '#f59e0b',
        lineWidth: 1,
        priceScaleId: 'rsi',
        lastValueVisible: true,
      });
      this.chart.priceScale('rsi').applyOptions({
        scaleMargins: { top: 0.75, bottom: 0 },
      });
      this.rsiSeries.setData(
        this.candles
          .map((c, i) =>
            r[i] == null
              ? null
              : {
                  time: c.time as unknown as import('lightweight-charts').UTCTimestamp,
                  value: r[i]!,
                },
          )
          .filter((x): x is NonNullable<typeof x> => x != null),
      );
    }

    if (this.indicators.has('macd')) {
      const m = macd(closes);
      this.macdSeries = this.chart.addHistogramSeries({
        priceScaleId: 'macd',
      });
      this.chart.priceScale('macd').applyOptions({
        scaleMargins: { top: 0.82, bottom: 0 },
      });
      this.macdSeries.setData(
        this.candles
          .map((c, i) =>
            m[i]?.hist == null
              ? null
              : {
                  time: c.time as unknown as import('lightweight-charts').UTCTimestamp,
                  value: m[i]!.hist!,
                  color: m[i]!.hist! >= 0 ? 'rgba(61,214,198,0.6)' : 'rgba(240,113,120,0.6)',
                },
          )
          .filter((x): x is NonNullable<typeof x> => x != null),
      );
      this.macdLine = this.chart.addLineSeries({
        color: '#7dd3fc',
        lineWidth: 1,
        priceScaleId: 'macd',
        lastValueVisible: false,
      });
      this.macdLine.setData(
        this.candles
          .map((c, i) =>
            m[i]?.macd == null
              ? null
              : {
                  time: c.time as unknown as import('lightweight-charts').UTCTimestamp,
                  value: m[i]!.macd!,
                },
          )
          .filter((x): x is NonNullable<typeof x> => x != null),
      );
    }
  }

  clearAnnotations() {
    const series = this.candleSeries ?? this.lineSeries;
    for (const pl of this.priceLines) {
      series?.removePriceLine(pl);
    }
    this.priceLines = [];
    for (const tl of this.trendLines) this.chart.removeSeries(tl);
    this.trendLines = [];
    series?.setMarkers([]);
  }

  applyAnnotations(annotations: Annotation[]) {
    this.clearAnnotations();
    const series = this.candleSeries ?? this.lineSeries;
    if (!series) return;

    const markers: {
      time: import('lightweight-charts').UTCTimestamp;
      position: 'aboveBar' | 'belowBar' | 'inBar';
      color: string;
      shape: 'circle' | 'square' | 'arrowUp' | 'arrowDown';
      text?: string;
    }[] = [];

    for (const a of annotations) {
      const color = a.color ?? '#3dd6c6';
      if (a.kind === 'horizontal') {
        const pl = series.createPriceLine({
          price: a.price,
          color,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: a.label ?? '',
        });
        this.priceLines.push(pl);
      } else if (a.kind === 'trendline') {
        const line = this.chart.addLineSeries({
          color,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        line.setData(
          a.points.map((p) => ({
            time: p.time as unknown as import('lightweight-charts').UTCTimestamp,
            value: p.price,
          })),
        );
        this.trendLines.push(line);
      } else if (a.kind === 'marker' || a.kind === 'text') {
        const m = a as MarkerAnnotation & { text?: string };
        markers.push({
          time: m.time as unknown as import('lightweight-charts').UTCTimestamp,
          position: m.position ?? 'aboveBar',
          color,
          shape: m.shape ?? 'circle',
          text: a.kind === 'text' ? a.text : m.text ?? a.label,
        });
      }
    }

    markers.sort((x, y) => Number(x.time) - Number(y.time));
    series.setMarkers(markers);
  }

  resize() {
    // autoSize handles it; kept for explicit calls
  }

  destroy() {
    this.chart.remove();
  }
}
