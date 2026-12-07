import React from 'react';
import {
  Activity,
  ArrowRight,
  Power,
  Radio,
  ShieldCheck,
  Wifi
} from 'lucide-react';
import CompactRelayControl from './CompactRelayControl';
import PowerCharts from './PowerCharts';
import RealtimeGauges from './RealtimeGauges';
import { formatDateTime, formatNumber } from '../utils/formatters';
import {
  getConnectionState,
  getProtectionState,
  getRelayState
} from '../utils/deviceStatus';

const toneStyles = {
  emerald: {
    icon: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    panel: 'border-emerald-200/80 bg-emerald-50/70 dark:border-emerald-900/70 dark:bg-emerald-950/20'
  },
  amber: {
    icon: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    dot: 'bg-amber-500',
    panel: 'border-amber-200/80 bg-amber-50/70 dark:border-amber-900/70 dark:bg-amber-950/20'
  },
  rose: {
    icon: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    dot: 'bg-rose-500',
    panel: 'border-rose-200/80 bg-rose-50/70 dark:border-rose-900/70 dark:bg-rose-950/20'
  },
  slate: {
    icon: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    dot: 'bg-slate-400',
    panel: 'border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/40'
  }
};

function StatusItem({ icon: Icon, title, state }) {
  const style = toneStyles[state.tone] || toneStyles.slate;

  return (
    <div className={`rounded-2xl border p-3.5 ${style.panel}`}>
      <div className="flex items-start gap-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.icon}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{state.label}</p>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {state.description}
          </p>
        </div>
      </div>
    </div>
  );
}

function ProtectionSummary({ thresholds, onOpenThresholds }) {
  const limits = [
    ['Sụt áp cảnh báo', `${formatNumber(thresholds?.under_voltage_v ?? 4.5, 2)} V`],
    ['Quá áp trip', `${formatNumber(thresholds?.over_voltage_v ?? 5.5, 2)} V`],
    ['Quá dòng trip', `${formatNumber((thresholds?.over_current_a ?? 0.04) * 1000, 0)} mA`],
    ['Quá công suất trip', `${formatNumber((thresholds?.over_power_w ?? 0.2) * 1000, 0)} mW`]
  ];

  return (
    <section className="guardian-panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">Ngưỡng bảo vệ</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Sụt áp chỉ cảnh báo, không ngắt tải</p>
          </div>
        </div>
      </div>

      <dl className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
        {limits.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="shrink-0 font-mono text-sm font-bold text-slate-800 dark:text-slate-200">{value}</dd>
          </div>
        ))}
      </dl>

      <button
        type="button"
        onClick={onOpenThresholds}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-bold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-300 dark:hover:bg-teal-950/70"
      >
        Chỉnh ngưỡng bảo vệ
        <ArrowRight className="h-4 w-4" />
      </button>
    </section>
  );
}

export default function OverviewPage({
  device,
  telemetry,
  thresholds,
  telemetryHistory,
  isConnected,
  onRelayChangeSuccess,
  onOpenThresholds
}) {
  const connection = getConnectionState(device, isConnected);
  const relay = getRelayState(device, telemetry);
  const protection = getProtectionState(telemetry, thresholds);
  const relayState = relay === 'on'
    ? { tone: 'emerald', label: 'Relay đang ON', description: 'Tải đang được cấp điện' }
    : relay === 'off'
      ? { tone: 'rose', label: 'Relay đang OFF', description: 'Tải đang được ngắt' }
      : { tone: 'slate', label: 'Chưa xác nhận relay', description: 'Chờ trạng thái từ thiết bị' };
  const lastUpdate = telemetry?.ts || device?.last_seen_at;
  const signal = Number(telemetry?.rssi);

  return (
    <section className="space-y-5 animate-in fade-in duration-200">
      <section className="guardian-panel overflow-hidden">
        <div className="border-b border-slate-100 bg-gradient-to-r from-teal-50 via-white to-cyan-50 px-5 py-5 dark:border-slate-800 dark:from-teal-950/25 dark:via-slate-850 dark:to-cyan-950/20 sm:px-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <p className="eyebrow">TỔNG QUAN THỜI GIAN THỰC</p>
              <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                Trạng thái nguồn DC
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Ưu tiên biểu đồ trực tiếp, số đo thiết yếu và điều khiển tải an toàn.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Wifi className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                {Number.isFinite(signal) ? `${signal} dBm` : 'Chờ tín hiệu Wi-Fi'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                {lastUpdate ? `Cập nhật ${formatDateTime(lastUpdate)}` : 'Chưa có số đo'}
              </span>
            </div>
          </div>
        </div>

        <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
          <StatusItem icon={Radio} title="Kết nối thiết bị" state={connection} />
          <StatusItem icon={Power} title="Trạng thái relay" state={relayState} />
          <StatusItem icon={ShieldCheck} title="Bảo vệ tải" state={protection} />
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-5">
          <PowerCharts telemetryHistory={telemetryHistory} />
          <RealtimeGauges telemetry={telemetry} thresholds={thresholds} />
        </div>

        <aside className="space-y-5 xl:sticky xl:top-28">
          <CompactRelayControl
            device={device}
            telemetry={telemetry}
            onRelayChangeSuccess={onRelayChangeSuccess}
          />
          <ProtectionSummary thresholds={thresholds} onOpenThresholds={onOpenThresholds} />
        </aside>
      </div>
    </section>
  );
}
