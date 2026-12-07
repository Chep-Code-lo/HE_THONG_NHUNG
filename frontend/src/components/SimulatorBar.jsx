import React, { useState } from 'react';
import { Cpu, AlertTriangle, ShieldAlert, Zap, RotateCcw, BatteryLow } from 'lucide-react';
import { injectFault } from '../utils/api';

export default function SimulatorBar({ onFaultInjected }) {
  const [activeFault, setActiveFault] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleInject = async (type) => {
    setLoading(true);
    try {
      await injectFault(type);
      setActiveFault(type === 'clear' ? null : type);
      if (onFaultInjected) onFaultInjected(type);
    } catch (err) {
      console.warn('Simulator error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 p-4 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400">
          <Cpu className="w-5 h-5 animate-pulse" />
        </div>
        <div>
          <span className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
            MÔ PHỎNG PHẦN CỨNG ESP32 + MCU-219 (INA219 I2C)
            <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
              I2C Bus 0x40
            </span>
          </span>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Giả lập các tình huống quá tải dòng DC, quá áp nguồn và sụt áp bình để kiểm tra ngắt mạch
          </p>
        </div>
      </div>

      {/* Fault Injection Buttons for INA219 */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          disabled={loading}
          onClick={() => handleInject('over_current')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
            activeFault === 'over_current'
              ? 'bg-rose-500 text-white border-rose-600 shadow-md'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
          title="Tạo dòng tải DC 2.8A vượt ngưỡng trip 2.5A"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
          Test Quá Dòng (2.8A)
        </button>

        <button
          disabled={loading}
          onClick={() => handleInject('over_voltage')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
            activeFault === 'over_voltage'
              ? 'bg-amber-500 text-white border-amber-600 shadow-md'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
          title="Tạo điện áp Bus 16.5V gây quá áp hệ 12V"
        >
          <Zap className="w-3.5 h-3.5 text-amber-500" />
          Test Quá Áp (16.5V)
        </button>

        <button
          disabled={loading}
          onClick={() => handleInject('under_voltage')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
            activeFault === 'under_voltage'
              ? 'bg-amber-500 text-white border-amber-600 shadow-md'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
          }`}
          title="Tạo sụt áp 8.2V cảnh báo cạn nguồn"
        >
          <BatteryLow className="w-3.5 h-3.5 text-amber-500" />
          Test Sụt Áp (8.2V)
        </button>

        <button
          disabled={loading}
          onClick={() => handleInject('clear')}
          className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 transition-all"
          title="Khôi phục trạng thái bình thường (12V / 1.2A)"
        >
          <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
          Bình Thường (12V)
        </button>
      </div>
    </div>
  );
}
