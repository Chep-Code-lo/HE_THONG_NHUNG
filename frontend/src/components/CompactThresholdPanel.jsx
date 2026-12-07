import React, { useState, useEffect } from 'react';
import { Shield, Save } from 'lucide-react';
import { updateThresholds } from '../utils/api';

// Backend/firmware van dung A va W de tranh thay doi giao thuc MQTT.
// Trang cài đặt chỉ quy đổi sang mA và mW để dễ tinh chỉnh tải nhỏ.
const fields = [
  ['under_voltage_v', 'Điện áp thấp tối thiểu', 'V', 0.01, 15.99, 0.01, 1],
  ['over_voltage_v', 'Điện áp cao tối đa', 'V', 0.02, 16, 0.01, 1],
  ['over_current_a', 'Dòng điện tối đa', 'mA', 0.01, 3200, 0.01, 1000],
  ['over_power_w', 'Công suất tối đa', 'mW', 0.01, 83200, 0.01, 1000],
  ['trip_delay_ms', 'Thời gian trễ ngắt', 'ms', 0, 5000, 1, 1]
];

const defaultDisplayForm = {
  under_voltage_v: 4.50,
  over_voltage_v: 5.50,
  over_current_a: 40,
  over_power_w: 200,
  trip_delay_ms: 200
};

function toDisplayForm(thresholds) {
  if (!thresholds) return defaultDisplayForm;

  return Object.fromEntries(
    fields.map(([key, , , , , , scale]) => {
      const value = thresholds[key];
      return [key, value == null ? '' : Number(value) * scale];
    })
  );
}

function toApiPayload(form) {
  return Object.fromEntries(
    fields.map(([key, , , , , , scale]) => [key, Number(form[key]) / scale])
  );
}

export default function CompactThresholdPanel({ device, currentThresholds }) {
  const [form, setForm] = useState(defaultDisplayForm);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (currentThresholds) setForm(toDisplayForm(currentThresholds));
  }, [currentThresholds]);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);

    try {
      await updateThresholds(device.id, toApiPayload(form));
      setNotice({
        text: 'Đã gửi cấu hình. Chờ thiết bị xác nhận ở thông báo.',
        error: false
      });
    } catch (e) {
      setNotice({ text: e.message, error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="guardian-panel p-5">
      <div className="flex items-center gap-3 mb-5">
        <span className="p-2 rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
          <Shield size={20}/>
        </span>
        <div>
          <h2 className="font-bold">Ngưỡng bảo vệ</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Cấu hình sụt áp, quá áp, dòng điện và công suất
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-4">
        {fields.map(([key, label, unit, min, max, step]) => (
          <label key={key} className="block text-sm font-medium">
            <span className="flex items-center justify-between mb-2">
              {label}
              <span className="text-slate-400 text-xs">{unit}</span>
            </span>
            <input
              aria-label={label}
              type="number"
              required
              min={min}
              max={max}
              step={step}
              value={form[key] ?? ''}
              onChange={e => setForm({ ...form, [key]: e.target.value })}
              className="guardian-input w-full"
            />
          </label>
        ))}

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Điện áp dùng đơn vị V. Dòng điện và công suất chỉnh theo mA / mW; hệ thống tự quy đổi về A / W khi gửi xuống thiết bị.
        </p>

        {notice && (
          <p
            role="status"
            className={`text-sm rounded-xl p-3 ${notice.error ? 'bg-rose-50 text-rose-700' : 'bg-teal-50 text-teal-800'}`}
          >
            {notice.text}
          </p>
        )}

        <button
          disabled={saving || !device || device.status !== 'online'}
          className="guardian-primary w-full flex items-center justify-center gap-2"
        >
          <Save size={16}/>
          {saving ? 'Đang gửi…' : 'Áp dụng ngưỡng'}
        </button>

        {device?.status !== 'online' && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Thiết bị cần online để nhận cấu hình.
          </p>
        )}
      </form>
    </section>
  );
}
