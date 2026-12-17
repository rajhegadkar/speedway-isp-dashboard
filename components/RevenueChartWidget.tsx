'use client';

import React, { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { formatINR } from '@/lib/billing-engine';

interface TrendItem {
  month: string;
  billed: number;
  collected: number;
}

interface RevenueChartWidgetProps {
  trendData: TrendItem[];
}

function compactINR(n: number) {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${Math.round(n)}`;
}

/** Rounds the axis maximum up to a "nice" number so gridlines read well. */
function niceMax(v: number) {
  if (v <= 0) return 1000;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

export default function RevenueChartWidget({ trendData = [] }: RevenueChartWidgetProps) {
  const [active, setActive] = useState<number | null>(null);
  const maxVal = niceMax(Math.max(0, ...trendData.map((d) => Math.max(d.billed, d.collected))));
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const focus = active ?? (trendData.length ? trendData.length - 1 : null);
  const focused = focus !== null ? trendData[focus] : null;
  const totalCollected = trendData.reduce((a, d) => a + d.collected, 0);
  const totalBilled = trendData.reduce((a, d) => a + d.billed, 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-md shadow-sky-600/20 shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Billing vs Collection</h3>
            <p className="text-xs text-slate-500">Last 6 months{focused ? ` · showing ${focused.month}` : ''}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-600">
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-sky-300"></span> Billed</span>
          <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500"></span> Collected</span>
        </div>
      </div>

      {/* Focused month readout (works on touch: tap a month) */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 min-w-0">
          <p className="text-[10px] font-bold uppercase text-slate-400 truncate">Billed</p>
          <p className="text-sm font-black text-slate-800 tabular-nums truncate">{focused ? formatINR(focused.billed) : '—'}</p>
        </div>
        <div className="rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2 min-w-0">
          <p className="text-[10px] font-bold uppercase text-emerald-700/70 truncate">Collected</p>
          <p className="text-sm font-black text-emerald-700 tabular-nums truncate">{focused ? formatINR(focused.collected) : '—'}</p>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 min-w-0">
          <p className="text-[10px] font-bold uppercase text-slate-400 truncate">6-mo rate</p>
          <p className="text-sm font-black text-slate-800 tabular-nums">{totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0}%</p>
        </div>
      </div>

      {trendData.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-xs text-slate-400">No billing data yet</div>
      ) : (
        <div className="flex gap-2">
          {/* Y axis */}
          <div className="flex flex-col justify-between h-44 sm:h-52 text-[10px] text-slate-400 tabular-nums text-right w-9 shrink-0 -mt-1.5 pb-0">
            {ticks.map((t) => (
              <span key={t}>{compactINR(maxVal * t)}</span>
            ))}
          </div>

          <div className="flex-1 min-w-0">
            <div className="relative h-44 sm:h-52">
              {/* gridlines */}
              {ticks.map((t) => (
                <div key={t} className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ top: `${(1 - t) * 100}%` }} />
              ))}
              <div className="absolute inset-0 flex items-end justify-around gap-1 sm:gap-3">
                {trendData.map((item, idx) => {
                  const bh = (item.billed / maxVal) * 100;
                  const ch = (item.collected / maxVal) * 100;
                  const isFocus = focus === idx;
                  return (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => setActive(idx)}
                      onMouseEnter={() => setActive(idx)}
                      aria-label={`${item.month}: billed ${formatINR(item.billed)}, collected ${formatINR(item.collected)}`}
                      className={`relative h-full flex-1 max-w-[64px] flex items-end justify-center gap-0.5 sm:gap-1 rounded-t-lg transition-colors ${isFocus ? 'bg-slate-100/70' : 'hover:bg-slate-50'}`}
                    >
                      <span className="w-[38%] max-w-[18px] rounded-t-md bg-sky-300 transition-[height] duration-500" style={{ height: `${item.billed > 0 ? Math.max(1.5, bh) : 0}%` }} />
                      <span className="w-[38%] max-w-[18px] rounded-t-md bg-emerald-500 transition-[height] duration-500" style={{ height: `${item.collected > 0 ? Math.max(1.5, ch) : 0}%` }} />
                    </button>
                  );
                })}
              </div>
            </div>
            {/* X labels */}
            <div className="flex justify-around gap-1 sm:gap-3 border-t border-slate-200 pt-1.5">
              {trendData.map((item, idx) => (
                <span key={idx} className={`flex-1 max-w-[64px] text-center text-[10px] sm:text-[11px] font-bold truncate ${focus === idx ? 'text-slate-900' : 'text-slate-500'}`}>
                  {item.month}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
