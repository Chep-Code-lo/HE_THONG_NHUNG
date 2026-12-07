import React, { useMemo } from 'react';
import {
  Activity,
  AreaChart as AreaChartIcon,
  Flame,
  Zap
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { formatTime, toTimestampMs } from '../utils/formatters';

const TREND_METRICS = [
  {
    id: 'voltage',
    label: 'Điện áp',
    unit: 'V',
    icon: Zap,
    stroke: '#2563eb',
    fill: '#2563eb',
    surface: 'border-blue-100 bg-blue-50/40 dark:border-blue-950/70 dark:bg-blue-950/10',
    iconSurface: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    precision: 2
  },
  {
    id: 'current',
    label: 'Dòng điện',
    unit: 'A',
    icon: Activity,
    stroke: '#059669',
    fill: '#059669',
    surface: 'border-emerald-100 bg-emerald-50/40 dark:border-emerald-950/70 dark:bg-emerald-950/10',
    iconSurface: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    precision: 3
  },
  {
    id: 'power',
    label: 'Công suất',
    unit: 'W',
    icon: Flame,
    stroke: '#7c3aed',
    fill: '#7c3aed',
    surface: 'border-violet-100 bg-violet-50/40 dark:border-violet-950/70 dark:bg-violet-950/10',
    iconSurface: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    precision: 3
  }
];

function toFiniteNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function TrendTooltip({ active, payload, label, metric }) {
  if (!active || !payload?.length) return null;

  const value = toFiniteNumber(payload[0].value);

  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-850/95">
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-1 text-sm font-black text-slate-900 dark:text-white">
        {value.toFixed(metric.precision)} <span className="text-xs text-slate-500">{metric.unit}</span>
      </p>
    </div>
  );
}

function MetricTrend({ metric, chartData }) {
  const Icon = metric.icon;
  const latest = chartData[chartData.length - 1];

  return (
    <article className={`min-w-0 rounded-2xl border p-3.5 ${metric.surface}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${metric.iconSurface}`}>
            <Icon className="h-4 w-4" />
          </span>
          <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{metric.label}</p>
        </div>
        <p className="shrink-0 text-right">
          <span className="metric-value text-base font-black text-slate-900 dark:text-white">
            {latest ? latest[metric.id].toFixed(metric.precision) : '--'}
          </span>
          <span className="ml-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">{metric.unit}</span>
        </p>
      </div>

      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 4, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id={`trend-${metric.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={metric.fill} stopOpacity={0.3} />
                <stop offset="95%" stopColor={metric.fill} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} vertical={false} />
            <XAxis
              dataKey="time"
              minTickGap={30}
              stroke="#94a3b8"
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              width={42}
              domain={['auto', 'auto']}
              stroke={metric.stroke}
              tick={{ fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value) => Number(value).toFixed(metric.precision)}
            />
            <Tooltip content={<TrendTooltip metric={metric} />} cursor={{ stroke: metric.stroke, strokeDasharray: '4 4' }} />
            <Area
              type="monotone"
              dataKey={metric.id}
              stroke={metric.stroke}
              strokeWidth={2.25}
              fill={`url(#trend-${metric.id})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </article>
  );
}

export default function PowerCharts({ telemetryHistory }) {
  const chartData = useMemo(() => (
    [...(telemetryHistory || [])]
      .map((item) => ({
        ts: toTimestampMs(item.ts),
        voltage: toFiniteNumber(item.voltage ?? item.v),
        current: toFiniteNumber(item.current ?? item.i),
        power: toFiniteNumber(item.power ?? item.p)
      }))
      .filter((item) => Number.isFinite(item.ts) && item.ts > 0)
      .sort((left, right) => left.ts - right.ts)
      .map((item) => ({ ...item, time: formatTime(item.ts) }))
  ), [telemetryHistory]);

  return (
    <section className="guardian-panel overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            <AreaChartIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Biểu đồ trực tiếp</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Điện áp, dòng điện và công suất hiển thị cùng lúc</p>
          </div>
        </div>
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Dữ liệu mới nhất theo thời gian</p>
      </div>

      <div className="p-4 sm:p-5">
        {chartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            Đang chờ dữ liệu thời gian thực từ cảm biến…
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-3">
            {TREND_METRICS.map((metric) => (
              <MetricTrend key={metric.id} metric={metric} chartData={chartData} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
