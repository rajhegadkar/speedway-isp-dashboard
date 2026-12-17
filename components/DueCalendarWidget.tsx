'use client';

import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { getTodayDateString } from '@/lib/billing-engine';

interface DueCalendarWidgetProps {
  onDayClick?: (dayDate: string) => void;
  /** Server "today" (IST). Falls back to the device clock. */
  today?: string;
  allClients: Array<{ payment_due_date: string; payment_status: string }>;
  /** Kept for backwards compatibility; not needed any more. */
  dueTodayList?: Array<{ payment_due_date: string }>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function DueCalendarWidget({ onDayClick, today: todayProp, allClients = [] }: DueCalendarWidgetProps) {
  const today = todayProp || getTodayDateString();
  const [todayYear, todayMonth] = today.split('-').map((v) => parseInt(v, 10));
  const [view, setView] = useState<{ year: number; month: number }>({ year: todayYear, month: todayMonth }); // month: 1-12
  const [selectedDay, setSelectedDay] = useState(today);

  const dueCountByDate = useMemo(() => {
    const map: Record<string, { total: number; unpaid: number }> = {};
    for (const c of allClients) {
      if (!c.payment_due_date) continue;
      const entry = (map[c.payment_due_date] ||= { total: 0, unpaid: 0 });
      entry.total++;
      if (c.payment_status !== 'PAID') entry.unpaid++;
    }
    return map;
  }, [allClients]);

  const { cells, monthLabel, monthTotals } = useMemo(() => {
    const first = new Date(Date.UTC(view.year, view.month - 1, 1));
    const daysInMonth = new Date(Date.UTC(view.year, view.month, 0)).getUTCDate();
    const offset = first.getUTCDay();
    const prefix = `${view.year}-${String(view.month).padStart(2, '0')}`;
    let unpaid = 0;
    let total = 0;
    const days = Array.from({ length: daysInMonth }, (_, i) => {
      const dayNum = i + 1;
      const dateStr = `${prefix}-${String(dayNum).padStart(2, '0')}`;
      const stats = dueCountByDate[dateStr] || { total: 0, unpaid: 0 };
      unpaid += stats.unpaid;
      total += stats.total;
      return { dayNum, dateStr, isToday: dateStr === today, isPast: dateStr < today, stats };
    });
    return {
      cells: [...Array.from({ length: offset }, () => null), ...days],
      monthLabel: first.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
      monthTotals: { unpaid, total },
    };
  }, [view, dueCountByDate, today]);

  const shift = (delta: number) => {
    setView((v) => {
      const d = new Date(Date.UTC(v.year, v.month - 1 + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
    });
  };
  const isCurrentMonth = view.year === todayYear && view.month === todayMonth;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/20 shrink-0">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Due Date Calendar</h3>
            <p className="text-xs text-slate-500 truncate">
              {monthTotals.unpaid} unpaid of {monthTotals.total} due this month
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 active:bg-slate-100">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setView({ year: todayYear, month: todayMonth })}
            disabled={isCurrentMonth}
            className="h-9 px-2.5 min-w-[118px] rounded-lg text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:hover:bg-transparent disabled:cursor-default"
            title={isCurrentMonth ? undefined : 'Back to this month'}
          >
            {monthLabel}
          </button>
          <button type="button" onClick={() => shift(1)} aria-label="Next month" className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 active:bg-slate-100">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center text-[11px] font-bold text-slate-400 mb-1">
        {WEEKDAYS.map((d, i) => (
          <span key={d}>
            <span className="sm:hidden">{WEEKDAYS_SHORT[i]}</span>
            <span className="hidden sm:inline">{d}</span>
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((d, idx) => {
          if (!d) return <div key={`blank-${idx}`} className="aspect-square sm:aspect-auto sm:h-12" />;
          const hasUnpaid = d.stats.unpaid > 0;
          const isSelected = selectedDay === d.dateStr;

          let bgClass = 'bg-slate-50 hover:bg-slate-100 text-slate-700';
          if (d.isToday) bgClass = 'bg-amber-100 text-amber-900 font-bold ring-2 ring-inset ring-amber-400';
          else if (d.isPast && hasUnpaid) bgClass = 'bg-rose-50 hover:bg-rose-100 text-rose-900 ring-1 ring-inset ring-rose-200';
          else if (hasUnpaid) bgClass = 'bg-sky-50 hover:bg-sky-100 text-sky-900 ring-1 ring-inset ring-sky-200';

          return (
            <button
              type="button"
              key={d.dateStr}
              onClick={() => {
                setSelectedDay(d.dateStr);
                if (onDayClick && d.stats.total > 0) onDayClick(d.dateStr);
              }}
              aria-label={`${d.dateStr}: ${d.stats.total > 0 ? `${d.stats.unpaid} unpaid of ${d.stats.total}` : 'no dues'}`}
              title={d.stats.total > 0 ? `${d.stats.unpaid} unpaid of ${d.stats.total} total` : ''}
              className={`aspect-square sm:aspect-auto sm:h-12 rounded-lg sm:rounded-xl p-0.5 sm:p-1 text-xs flex flex-col items-center justify-center sm:justify-between gap-0.5 transition-colors ${bgClass} ${
                isSelected && !d.isToday ? 'outline outline-2 outline-indigo-500 -outline-offset-2' : ''
              } ${d.stats.total === 0 ? 'cursor-default' : ''}`}
            >
              <span className="text-[11px] font-semibold leading-none tabular-nums">{d.dayNum}</span>
              {d.stats.total > 0 && (
                <span
                  className={`min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center leading-none ${
                    hasUnpaid ? (d.isToday ? 'bg-amber-500 text-white' : d.isPast ? 'bg-rose-500 text-white' : 'bg-sky-600 text-white') : 'bg-emerald-500 text-white'
                  }`}
                >
                  {hasUnpaid ? d.stats.unpaid : '✓'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-4 text-[11px] font-semibold text-slate-600">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Paid</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sky-600"></span> Upcoming</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Today</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Overdue</span>
      </div>
    </div>
  );
}
