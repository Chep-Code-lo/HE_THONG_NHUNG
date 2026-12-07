import React, { useState } from 'react';
import {
  Power,
  ShieldAlert,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { setRelayState, manualRelaySwitch } from '../utils/api';

export default function RelayControl({
  device,
  telemetry,
  onRelayChangeSuccess
}) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [pendingState, setPendingState] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const relayState = telemetry?.relay || device?.relay_state || 'on';
  const isCircuitActive = relayState === 'on';
  const currentAmps = telemetry?.i || 0;

  const isWeldedWarning = !isCircuitActive && currentAmps > 0.5;

  const handleToggleClick = (targetState) => {
    if (!isUnlocked) return;
    setPendingState(targetState);
    setShowConfirmModal(true);
    setErrorMsg(null);
  };

  const confirmRelayAction = async () => {
    if (!pendingState || !device?.id) return;
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const res = await setRelayState(device.id, pendingState);
      setShowConfirmModal(false);
      if (onRelayChangeSuccess) onRelayChangeSuccess(pendingState);
    } catch (err) {
      setErrorMsg(err.message || 'Lỗi khi gửi lệnh');
    } finally {
      setIsLoading(false);
    }
  };

  const handleMechanicalPress = async () => {
    const nextState = isCircuitActive ? 'off' : 'on';
    try {
      await manualRelaySwitch(nextState);
      if (onRelayChangeSuccess) onRelayChangeSuccess(nextState);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 p-5 sm:p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div
            className={`p-2.5 rounded-xl border ${
              isCircuitActive
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400'
            }`}
          >
            <Power className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              Điều Khiển Relay Latching 30A
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Ký số HMAC-SHA256
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Công nghệ giữ trạng thái cơ khí - Đóng cắt an toàn phụ tải 1 pha
            </p>
          </div>
        </div>

        {/* Lock / Unlock Safety Guard */}
        <button
          onClick={() => setIsUnlocked(!isUnlocked)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all ${
            isUnlocked
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          {isUnlocked ? <Unlock className="w-3.5 h-3.5 text-amber-600" /> : <Lock className="w-3.5 h-3.5" />}
          <span>{isUnlocked ? 'Đã Mở Khóa' : 'Khóa An Toàn'}</span>
        </button>
      </div>

      {/* Main Switch & Status */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
        {/* Status Display */}
        <div className="space-y-1">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Trạng Thái Tiếp Điểm
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`text-2xl sm:text-3xl font-black font-mono tracking-tight ${
                isCircuitActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {isCircuitActive ? 'ĐANG ĐÓNG (ON)' : 'ĐÃ NGẮT (OFF)'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isCircuitActive
              ? 'Nguồn điện cấp bình thường đến thiết bị tiêu thụ.'
              : 'Tiếp điểm hở, đường dây tải được cách ly an toàn.'}
          </p>
        </div>

        {/* Big Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            disabled={!isUnlocked || isCircuitActive || isLoading}
            onClick={() => handleToggleClick('on')}
            className={`w-full sm:w-36 py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-all ${
              isCircuitActive
                ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                : !isUnlocked
                ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-lg shadow-emerald-600/25 active:scale-95'
            }`}
          >
            <Power className="w-4 h-4" />
            ĐÓNG NGUỒN
          </button>

          <button
            disabled={!isUnlocked || !isCircuitActive || isLoading}
            onClick={() => handleToggleClick('off')}
            className={`w-full sm:w-36 py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 border transition-all ${
              !isCircuitActive
                ? 'opacity-40 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                : !isUnlocked
                ? 'opacity-60 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                : 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500 shadow-lg shadow-rose-600/25 active:scale-95'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            CẮT KHẨN CẤP
          </button>
        </div>

        {/* Local Hardware Info */}
        <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
            <span>Tiếp điểm dính (Welding):</span>
            {isWeldedWarning ? (
              <span className="text-rose-600 font-bold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> BÁO ĐỘNG DÍNH!
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Bình thường
              </span>
            )}
          </div>

          <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
            <span>Cơ chế an toàn:</span>
            <span className="font-semibold text-blue-600 dark:text-blue-400">Fail-safe giữ trạng thái</span>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-slate-500">Công tắc cơ khí tại chỗ:</span>
            <button
              onClick={handleMechanicalPress}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Gạt cơ tại chỗ
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-500">
              <ShieldAlert className="w-6 h-6" />
              <h4 className="text-lg font-bold text-slate-900 dark:text-white">Xác Nhận Lệnh Điều Khiển</h4>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300">
              Bạn có chắc chắn muốn phát lệnh{' '}
              <strong className={pendingState === 'on' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                {pendingState === 'on' ? 'ĐÓNG ĐIỆN (ON)' : 'CẮT NGUỒN (OFF)'}
              </strong>{' '}
              cho aptomat <code className="font-bold text-blue-600 dark:text-blue-400">{device?.name}</code>?
            </p>

            <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
              <p>• Ký số HMAC-SHA256 với Secret Key trong vùng nhớ mã hóa</p>
              <p>• Nonce tăng dần chống Replay attack & Timestamp 30s</p>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-600">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={confirmRelayAction}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all ${
                  pendingState === 'on'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {isLoading ? 'Đang ký và phát...' : 'Xác Nhận Thực Thi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
