import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  ShieldAlert,
  AlertTriangle,
  ShieldCheck,
  CheckCircle,
  FileCheck
} from 'lucide-react';
import { formatDateTime } from '../utils/formatters';
import { getExcelExportUrl } from '../utils/api';
import { getEventMessageLabel, getEventSeverity, getEventTypeLabel } from '../utils/eventPresentation';

export default function ReportsPage({ device, events, auditLogs }) {
  const [activeTab, setActiveTab] = useState('events'); // 'events' | 'audit'

  const handleExportExcel = () => {
    if (!device?.id) return;
    window.open(getExcelExportUrl(device.id), '_blank');
  };

  const getSeverityBadge = (event) => {
    // Under-voltage is warning-only and does not cut the relay. This also
    // normalizes legacy UNDER_VOLTAGE_TRIP rows in the presentation layer.
    const level = getEventSeverity(event);

    switch (level) {
      case 'CRITICAL':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <ShieldAlert className="w-4 h-4" /> NGUY CẤP (TRIP)
          </span>
        );
      case 'WARNING':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-bold bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <AlertTriangle className="w-4 h-4" /> CẢNH BÁO
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-semibold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
            <ShieldCheck className="w-4 h-4" /> THÔNG TIN
          </span>
        );
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 font-sans">
      {/* Top Banner with Excel Export Action */}
      <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 sm:p-7 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 shadow-sm">
            <FileSpreadsheet className="w-8 h-8" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              Báo Cáo Vận Hành & Xuất File Excel
            </h2>
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              Xuất dữ liệu chi tiết ra định dạng bảng tính tiêu chuẩn (.xlsx) bao gồm 3 sheet chuyên biệt
            </p>
          </div>
        </div>

        {/* Big Export Button */}
        <button
          onClick={handleExportExcel}
          className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-base shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2.5 transition-all active:scale-95"
        >
          <Download className="w-5 h-5" />
          <span>Tải Báo Cáo Excel (.xlsx)</span>
        </button>
      </div>

      {/* Sheet Contents Description Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-50 dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400 mb-1.5 flex items-center gap-2">
            <FileCheck className="w-4 h-4" /> Sheet 1: Dữ Liệu INA219
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Chuỗi dữ liệu thời gian thực: Điện áp Bus V_bus, Dòng điện DC, Công suất P, điện năng tích lũy (kWh), trạng thái relay và tín hiệu Wi-Fi.
          </p>
        </div>

        <div className="bg-slate-50 dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="text-sm sm:text-base font-bold text-rose-600 dark:text-rose-400 mb-1.5 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" /> Sheet 2: Sự Cố & Cảnh Báo Bảo Vệ
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Sụt áp được ghi là cảnh báo, relay vẫn giữ ON. Quá áp, quá dòng và quá công suất được ghi là sự cố trip ngắt mạch.
          </p>
        </div>

      </div>

      <p className="text-sm text-slate-500">Excel có thêm bảng ước tính tiền điện theo tổng kWh và bảng giá mẫu đã cấu hình.</p>

      {/* Tab Filter Tables */}
      <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2">
            <span className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Bảng Tra Cứu Nhật Ký Trực Tuyến
            </span>
          </div>

          <div className="flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
            <button
              onClick={() => setActiveTab('events')}
              className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                activeTab === 'events'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Sự Cố & Cảnh Báo ({events?.length || 0})
            </button>
            <button
              onClick={() => setActiveTab('audit')}
              className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                activeTab === 'audit'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Audit Log Ký Lệnh ({auditLogs?.length || 0})
            </button>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto max-h-96 overflow-y-auto pr-1">
          {activeTab === 'events' ? (
            <table className="w-full text-left text-sm sm:text-base border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider sticky top-0 bg-white dark:bg-slate-850">
                  <th className="py-3.5 px-3.5 text-sm font-bold">Thời gian</th>
                  <th className="py-3.5 px-3.5 text-sm font-bold">Mức độ</th>
                  <th className="py-3.5 px-3.5 text-sm font-bold">Loại sự kiện</th>
                  <th className="py-3.5 px-3.5 text-sm font-bold">Nội dung chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(!events || events.length === 0) ? (
                  <tr>
                    <td colSpan="4" className="py-10 text-center text-slate-500 font-medium text-sm sm:text-base">
                      Không có sự cố hoặc cảnh báo nào được ghi nhận. Thiết bị đang hoạt động bình thường!
                    </td>
                  </tr>
                ) : (
                  events.map((ev, idx) => (
                    <tr key={ev.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
                      <td className="py-3.5 px-3.5 font-mono text-slate-500 whitespace-nowrap text-sm">
                        {formatDateTime(ev.ts)}
                      </td>
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        {getSeverityBadge(ev)}
                      </td>
                      <td className="py-3.5 px-3.5 font-mono font-bold text-blue-600 dark:text-blue-400 text-sm sm:text-base">
                        {getEventTypeLabel(ev)}
                      </td>
                      <td className="py-3.5 px-3.5 text-slate-800 dark:text-slate-200 font-medium text-sm sm:text-base">
                        {getEventMessageLabel(ev)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-sm sm:text-base border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider sticky top-0 bg-white dark:bg-slate-850">
                  <th className="py-3.5 px-3.5 text-sm font-bold">Thời gian</th>
                  <th className="py-3.5 px-3.5 text-sm font-bold">Người thực hiện</th>
                  <th className="py-3.5 px-3.5 text-sm font-bold">Thao tác</th>
                  <th className="py-3.5 px-3.5 text-sm font-bold">Mục tiêu</th>
                  <th className="py-3.5 px-3.5 text-sm font-bold">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(!auditLogs || auditLogs.length === 0) ? (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-slate-500 font-medium text-sm sm:text-base">
                      Chưa có nhật ký audit nào.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log, idx) => (
                    <tr key={log.id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
                      <td className="py-3.5 px-3.5 font-mono text-slate-500 whitespace-nowrap text-sm">
                        {formatDateTime(log.ts)}
                      </td>
                      <td className="py-3.5 px-3.5 font-bold text-slate-800 dark:text-slate-200 text-sm sm:text-base">
                        {log.actor_id}
                      </td>
                      <td className="py-3.5 px-3.5">
                        <span className="font-mono font-bold px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 text-sm">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3.5 px-3.5 font-mono text-slate-600 dark:text-slate-300 text-sm">
                        {log.target}
                      </td>
                      <td className="py-3.5 px-3.5 font-mono text-xs text-slate-500">
                        {log.metadata}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
