"use client";

import { useEffect, useRef, useState } from "react";
import { AreaSeries, ColorType, HistogramSeries, type UTCTimestamp, createChart } from "lightweight-charts";
import { useTheme } from "next-themes";
import { useMarket } from "~~/hooks/fold/useFold";
import { compactUsd, price } from "~~/utils/fold/format";
import type { Range } from "~~/utils/fold/types";

const RANGES: { id: Range; label: string }[] = [
  { id: "1D", label: "1D" },
  { id: "1W", label: "1W" },
  { id: "1M", label: "1M" },
  { id: "ALL", label: "All" },
];

const Change = ({ value }: { value: number }) => (
  <span className={`font-semibold tabular-nums ${value >= 0 ? "text-up" : "text-down"}`}>
    {value >= 0 ? "▲" : "▼"} {Math.abs(value * 100).toFixed(1)}%
  </span>
);

export const PriceChart = () => {
  const [range, setRange] = useState<Range>("1W");
  const { data, isError, isPlaceholderData } = useMarket(range);
  const { resolvedTheme } = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ price: number; time: number }>();

  const candles = data?.candles;
  const first = candles?.[0]?.open;
  const rangeChange = first && data ? data.price / first - 1 : undefined;
  const up = (rangeChange ?? 0) >= 0;

  useEffect(() => {
    if (!box.current || !candles?.length) return;
    const css = getComputedStyle(document.documentElement);
    const color = css.getPropertyValue(up ? "--up" : "--down").trim();
    const muted = css.getPropertyValue("--muted").trim();
    const chart = createChart(box.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: muted,
        fontFamily: getComputedStyle(document.body).fontFamily,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: `${muted}26` } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.24 } },
      timeScale: { borderVisible: false, timeVisible: range !== "ALL", fixLeftEdge: true, fixRightEdge: true },
      crosshair: { horzLine: { visible: false, labelVisible: false } },
      handleScroll: false,
      handleScale: false,
    });
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: "",
      color: `${muted}40`,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    const area = chart.addSeries(AreaSeries, {
      lineColor: color,
      lineWidth: 2,
      topColor: `${color}40`,
      bottomColor: `${color}00`,
      priceFormat: { type: "custom", minMove: 0.0001, formatter: (v: number) => (v < 0 ? "" : v.toFixed(4)) },
    });
    // The chart library prints UTC. Shift by the local offset so times match the reader's clock.
    const local = (t: number) => (t - new Date(t * 1000).getTimezoneOffset() * 60) as UTCTimestamp;
    const byTime = new Map(candles.map(c => [local(c.time) as number, c]));
    const points = [...byTime.entries()].sort(([a], [b]) => a - b);
    area.setData(points.map(([time, c]) => ({ time: time as UTCTimestamp, value: c.close })));
    volume.setData(points.map(([time, c]) => ({ time: time as UTCTimestamp, value: c.volume })));
    chart.timeScale().fitContent();
    chart.subscribeCrosshairMove(e => {
      const c = e.time ? byTime.get(e.time as number) : undefined;
      setHover(c && { price: c.close, time: c.time });
    });
    return () => chart.remove();
  }, [candles, range, up, resolvedTheme]);

  return (
    <section className="min-w-0" aria-label="FOLD price">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="m-0 text-sm font-medium text-muted">FOLD price</h1>
          <div className="mt-2 text-5xl font-semibold tracking-tight tabular-nums sm:text-6xl">
            {data ? price(hover?.price ?? data.price) : <span className="skeleton inline-block h-12 w-44" />}
          </div>
          <div className="mt-2 h-6 text-sm">
            {hover ? (
              <span className="text-muted">
                {new Date(hover.time * 1000).toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
            ) : (
              rangeChange !== undefined &&
              !isPlaceholderData && (
                <>
                  <Change value={rangeChange} />{" "}
                  <span className="text-muted">
                    {{ "1D": "past day", "1W": "past week", "1M": "past month", ALL: "since launch" }[range]}
                  </span>
                </>
              )
            )}
          </div>
        </div>
        <div className="join" role="group" aria-label="Chart range">
          {RANGES.map(r => (
            <button
              key={r.id}
              className={`btn btn-sm join-item ${range === r.id ? "btn-neutral" : "btn-ghost"}`}
              aria-pressed={range === r.id}
              onClick={() => {
                setHover(undefined);
                setRange(r.id);
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative mt-4 h-64 sm:h-80">
        <div ref={box} className={`h-full transition-opacity ${isPlaceholderData ? "opacity-40" : ""}`} />
        {!candles && !isError && <div className="skeleton absolute inset-0" />}
        {isError && !candles && (
          <div className="absolute inset-0 grid place-items-center text-muted">
            Price data is unavailable right now.
          </div>
        )}
      </div>
      {data && (
        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3 text-sm">
          {[
            ["24h change", <Change key="c" value={data.change24h / 100} />],
            ["24h volume", compactUsd(data.volume24h)],
            ...(data.marketCap ? [["Market cap", compactUsd(data.marketCap)]] : []),
            ["Pool liquidity", compactUsd(data.liquidity)],
          ].map(([label, value]) => (
            <div key={label as string}>
              <dt className="text-muted">{label}</dt>
              <dd className="m-0 font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
};
