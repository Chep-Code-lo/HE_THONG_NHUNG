import React from 'react';
import OverflowMarquee from './OverflowMarquee';

export default function MetricCard({
  title,
  value,
  unit,
  icon: Icon,
  color = 'blue',
  subValue,
  status = 'normal',
  statusLabel,
  progress = 0,
  titleMarquee = true,
  subValueMarquee = true,
  valueMarquee = false
}) {
  const colorMap = {
    blue: {
      bg: 'bg-white dark:bg-slate-850',
      border: 'border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-400 hover:shadow-blue-500/15',
      badgeBg: 'bg-blue-50 dark:bg-blue-950/80',
      text: 'text-blue-600 dark:text-blue-400',
      progress: 'bg-blue-600'
    },
    cyan: {
      bg: 'bg-white dark:bg-slate-850',
      border: 'border-slate-200 dark:border-slate-700 hover:border-cyan-400 dark:hover:border-cyan-400 hover:shadow-cyan-500/15',
      badgeBg: 'bg-cyan-50 dark:bg-cyan-950/80',
      text: 'text-cyan-600 dark:text-cyan-400',
      progress: 'bg-cyan-500'
    },
    emerald: {
      bg: 'bg-white dark:bg-slate-850',
      border: 'border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-400 hover:shadow-emerald-500/15',
      badgeBg: 'bg-emerald-50 dark:bg-emerald-950/80',
      text: 'text-emerald-600 dark:text-emerald-400',
      progress: 'bg-emerald-500'
    },
    amber: {
      bg: 'bg-white dark:bg-slate-850',
      border: 'border-slate-200 dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-400 hover:shadow-amber-500/15',
      badgeBg: 'bg-amber-50 dark:bg-amber-950/80',
      text: 'text-amber-600 dark:text-amber-400',
      progress: 'bg-amber-500'
    },
    rose: {
      bg: 'bg-white dark:bg-slate-850',
      border: 'border-slate-200 dark:border-slate-700 hover:border-rose-400 dark:hover:border-rose-400 hover:shadow-rose-500/15',
      badgeBg: 'bg-rose-50 dark:bg-rose-950/80',
      text: 'text-rose-600 dark:text-rose-400',
      progress: 'bg-rose-500'
    },
    purple: {
      bg: 'bg-white dark:bg-slate-850',
      border: 'border-slate-200 dark:border-slate-700 hover:border-purple-400 dark:hover:border-purple-400 hover:shadow-purple-500/15',
      badgeBg: 'bg-purple-50 dark:bg-purple-950/80',
      text: 'text-purple-600 dark:text-purple-400',
      progress: 'bg-purple-500'
    }
  };

  const c = colorMap[color] || colorMap.blue;
  const alertLabel = statusLabel || (status === 'danger' ? 'NGUY HIỂM' : 'CẢNH BÁO');
  const alertClass = status === 'danger'
    ? 'bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-300'
    : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300';

  return (
    <div
      className={`group rounded-2xl border p-3.5 sm:p-4 transition-all duration-300 shadow-sm hover:shadow-lg  ${c.bg} ${c.border} font-sans relative overflow-hidden`}
      style={{ borderTop: `3px solid ${{ blue: "#2563eb", cyan: "#0891b2", emerald: "#0f766e", amber: "#d97706", rose: "#e11d48", purple: "#7c3aed" }[color] || "#0f766e"}` }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-1.5 min-w-0">
          <OverflowMarquee
            enabled={titleMarquee}
            label={title}
            className="text-xs sm:text-[13px] font-bold text-slate-500 dark:text-slate-400 tracking-wide"
          >
            {title}
          </OverflowMarquee>
        </div>
        {Icon && (
          <div
            className={`flex items-center justify-center w-7 h-7 rounded-lg border border-slate-100 dark:border-slate-800 ${c.badgeBg} ${c.text} shrink-0 transition-transform duration-300 group-hover:scale-110`}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="mt-2 min-w-0 leading-none">
        {valueMarquee ? (
          <OverflowMarquee
            label={`${value} ${unit}`}
            className="metric-reading"
            contentClassName="overflow-marquee__content--reading"
          >
            <span className="metric-value text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white leading-none">
              {value}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 leading-none">{unit}</span>
          </OverflowMarquee>
        ) : (
          <div className="flex items-baseline gap-1.5">
            <span className="metric-value text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white leading-none">
              {value}
            </span>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 leading-none">{unit}</span>
          </div>
        )}
      </div>

      {subValue && (
        <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between leading-none">
          <OverflowMarquee
            enabled={subValueMarquee}
            label={subValue}
            className="min-w-0 flex-1"
          >
            {subValue}
          </OverflowMarquee>
          {status !== 'normal' && (
            <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] whitespace-nowrap ml-1 ${alertClass}`}>
              {alertLabel}
            </span>
          )}
        </div>
      )}

      {/* Progress bar */}
      <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
        <div
          className={`h-full transition-all duration-700 rounded-full ${c.progress}`}
          style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
        />
      </div>
    </div>
  );
}
