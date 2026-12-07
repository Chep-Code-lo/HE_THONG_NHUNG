import React, { useState } from 'react';
import { Cpu, AlertTriangle, Zap, BatteryLow, RotateCcw } from 'lucide-react';
import { injectFault } from '../utils/api';

export default function CompactSimulatorWidget({ onFaultInjected }) {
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
    <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2.5 font-sans">
      {/* Mini Header */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
            <Cpu className="w-4 h-4 animate-pulse" />
          </div>
          <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
            Test Lỗi Mô Phỏng
          </span>
        </div>
        <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded-md">
          I2C 0x40
        </span>
      </div>

      {/* Grid of Mini Test Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          disabled={loading}
          onClick={() => handleInject('over_current')}
          className={`h-8 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
            activeFault === 'over_current'
              ? 'bg-rose-500 text-white border-rose-600'
              : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
          title="Tạo dòng tải DC 2.8A"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
          <span>Quá Dòng (2.8A)</span>
        </button>

        <button
          disabled={loading}
          onClick={() => handleInject('over_voltage')}
          className={`h-8 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
            activeFault === 'over_voltage'
              ? 'bg-amber-500 text-white border-amber-600'
              : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
          title="Tạo quá áp 16.5V"
        >
          <Zap className="w-3.5 h-3.5 text-amber-500" />
          <span>Quá Áp (16.5V)</span>
        </button>

        <button
          disabled={loading}
          onClick={() => handleInject('under_voltage')}
          className={`h-8 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
            activeFault === 'under_voltage'
              ? 'bg-amber-500 text-white border-amber-600'
              : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
          title="Tạo sụt áp 8.2V"
        >
          <BatteryLow className="w-3.5 h-3.5 text-amber-500" />
          <span>Sụt Áp (8.2V)</span>
        </button>

        <button
          disabled={loading}
          onClick={() => handleInject('clear')}
          className="h-8 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all"
          title="Khôi phục bình thường"
        >
          <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
          <span>Bình Thường</span>
        </button>
      </div>
    </div>
  );
}
