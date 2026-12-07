import React, { useEffect, useState } from 'react';
import { Lock, Loader2, Power, Unlock } from 'lucide-react';
import { setRelayState } from '../utils/api';

function getRelayPresentation({ online, state }) {
  if (!online) {
    return {
      panel: 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60',
      eyebrow: 'THIẾT BỊ OFFLINE',
      title: 'Chưa thể xác nhận relay',
      detail: 'Kết nối lại thiết bị để gửi lệnh điều khiển.'
    };
  }

  if (state === 'on') {
    return {
      panel: 'border-teal-200 bg-teal-50 dark:border-teal-900 dark:bg-teal-950/35',
      eyebrow: 'RELAY THỰC TẾ',
      title: 'Đang cấp điện',
      detail: 'Thiết bị báo relay đang ON.'
    };
  }

  if (state === 'off') {
    return {
      panel: 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/35',
      eyebrow: 'RELAY THỰC TẾ',
      title: 'Đã ngắt tải',
      detail: 'Thiết bị báo relay đang OFF.'
    };
  }

  return {
    panel: 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/60',
    eyebrow: 'RELAY THỰC TẾ',
    title: 'Chờ trạng thái',
    detail: 'Chưa nhận được telemetry của relay.'
  };
}

export default function CompactRelayControl({ device, telemetry, onRelayChangeSuccess }) {
  const [unlocked, setUnlocked] = useState(false);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setUnlocked(false);
    setTarget(null);
    setError('');
  }, [device?.id]);

  const state = telemetry?.relay ?? device?.relay_state;
  const online = device?.status === 'online';
  const presentation = getRelayPresentation({ online, state });

  async function sendCommand() {
    if (!target || !device?.id) return;

    setBusy(true);
    setError('');

    try {
      await setRelayState(device.id, target);
      const requestedState = target;
      setTarget(null);
      onRelayChangeSuccess?.(requestedState);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const lockLabel = unlocked ? 'Khóa điều khiển relay' : 'Mở khóa điều khiển relay';

  return (
    <section className="guardian-panel p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
            <Power className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white">Điều khiển relay</h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Có xác nhận từ thiết bị</p>
          </div>
        </div>
        <button
          type="button"
          aria-label={lockLabel}
          title={lockLabel}
          onClick={() => setUnlocked((current) => !current)}
          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
            unlocked
              ? 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-900 dark:bg-teal-950/60 dark:text-teal-300'
              : 'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {unlocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
        </button>
      </div>

      <div className={`mt-5 rounded-2xl border p-4 ${presentation.panel}`}>
        <p className="text-[11px] font-bold tracking-[0.13em] text-slate-500 dark:text-slate-400">{presentation.eyebrow}</p>
        <p className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">{presentation.title}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{presentation.detail}</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!unlocked || !online || busy || state === 'on'}
          onClick={() => setTarget('on')}
          className="guardian-primary"
        >
          Bật relay
        </button>
        <button
          type="button"
          disabled={!unlocked || !online || busy || state === 'off'}
          onClick={() => setTarget('off')}
          className="rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500"
        >
          Ngắt relay
        </button>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {unlocked
          ? 'Lệnh bật chỉ có hiệu lực khi thiết bị không bị khóa bởi bảo vệ.'
          : 'Mở khóa để gửi lệnh; nút cứng trên mạch vẫn hoạt động độc lập.'}
      </p>

      {error && <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-300">{error}</p>}

      {target && (
        <div role="dialog" aria-modal="true" aria-label="Xác nhận điều khiển relay" className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4">
          <div className="guardian-panel w-full max-w-sm space-y-4 p-6">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">
              {target === 'on' ? 'Bật nguồn tải?' : 'Ngắt nguồn tải?'}
            </h3>
            <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Lệnh sẽ được gửi tới thiết bị và chỉ hoàn tất khi thiết bị phản hồi.
            </p>
            {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setTarget(null)}
                className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={sendCommand}
                className="guardian-primary inline-flex items-center gap-2"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {busy ? 'Đang gửi…' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
