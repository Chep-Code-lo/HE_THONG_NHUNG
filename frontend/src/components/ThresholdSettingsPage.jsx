import React from 'react';
import CompactThresholdPanel from './CompactThresholdPanel';

export default function ThresholdSettingsPage(props) {
  return (
    <div className="mx-auto max-w-2xl space-y-5 animate-in fade-in duration-200">
      <section>
        <p className="eyebrow">CẤU HÌNH THIẾT BỊ</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Giới hạn vận hành</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
          Sụt áp là cảnh báo giữ relay ON. Quá áp, quá dòng và quá công suất sẽ trip để ngắt tải.
        </p>
      </section>

      <CompactThresholdPanel {...props} />

      <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
        Cấu hình chỉ có hiệu lực sau khi thiết bị xác nhận. Khi mất mạng, ESP32 tiếp tục bảo vệ theo ngưỡng đã lưu.
      </p>
    </div>
  );
}
