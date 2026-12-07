import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, ShieldCheck, Key, ListFilter } from 'lucide-react';
import { formatDateTime } from '../utils/formatters';
import { getEventMessageLabel, getEventSeverity, getEventTypeLabel } from '../utils/eventPresentation';

export default function EventLogTable({ events, auditLogs }) {
  const [activeTab, setActiveTab] = useState('events'); // 'events' | 'audit'

  const getSeverityBadge = (event) => {
    // Legacy records may call under-voltage a trip, but the current protection
    // rule is warning-only: relay remains ON while voltage is low.
    const level = getEventSeverity(event);

    switch (level) {
      case 'CRITICAL':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-950/80 text-rose-400 border border-rose-800">
            <ShieldAlert className="w-3 h-3" /> NGUY CẤP (TRIP)
          </span>
        );
      case 'WARNING':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-950/80 text-amber-400 border border-amber-800">
            <AlertTriangle className="w-3 h-3" /> CẢNH BÁO
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-cyan-950/60 text-cyan-400 border border-cyan-800/60">
            <ShieldCheck className="w-3 h-3" /> THÔNG TIN
          </span>
        );
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-cyber-850/80 p-5 sm:p-6 backdrop-blur-md shadow-lg">
      {/* Tab Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-cyan-950/50 border border-cyan-800 text-cyan-400">
            <ListFilter className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">Nhật Ký Bảo Vệ & An Ninh Hệ Thống</h4>
            <p className="text-[11px] text-slate-400">Ghi nhận cảnh báo sụt áp, sự cố trip và chữ ký lệnh</p>
          </div>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center p-1 rounded-xl bg-cyber-900 border border-slate-800 self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('events')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'events'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sự Cố & Cảnh Báo ({events?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'audit'
                ? 'bg-cyan-500 text-slate-950 font-bold shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Audit Log Ký Lệnh ({auditLogs?.length || 0})
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="mt-4 overflow-x-auto max-h-80 overflow-y-auto pr-1">
        {activeTab === 'events' ? (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider sticky top-0 bg-cyber-850">
                <th className="py-2.5 px-3">Thời gian</th>
                <th className="py-2.5 px-3">Mức độ</th>
                <th className="py-2.5 px-3">Loại sự cố</th>
                <th className="py-2.5 px-3">Chi tiết & Diễn giải</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(!events || events.length === 0) ? (
                <tr>
                  <td colSpan="4" className="py-8 text-center text-slate-500">
                    Không có sự cố nào ghi nhận. Hệ thống đang vận hành an toàn!
                  </td>
                </tr>
              ) : (
                events.map((ev, idx) => (
                  <tr key={ev.id || idx} className="hover:bg-cyber-900/50 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                      {formatDateTime(ev.ts)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {getSeverityBadge(ev)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-cyan-300 font-medium">
                      {getEventTypeLabel(ev)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{getEventMessageLabel(ev)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider sticky top-0 bg-cyber-850">
                <th className="py-2.5 px-3">Thời gian</th>
                <th className="py-2.5 px-3">Tác nhân</th>
                <th className="py-2.5 px-3">Hành động</th>
                <th className="py-2.5 px-3">Mục tiêu</th>
                <th className="py-2.5 px-3">Metadata (HMAC / Nonce)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(!auditLogs || auditLogs.length === 0) ? (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-slate-500">
                    Chưa có nhật ký audit.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log, idx) => (
                  <tr key={log.id || idx} className="hover:bg-cyber-900/50 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                      {formatDateTime(log.ts)}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-300">
                      {log.actor_id}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-400">
                      {log.target}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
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
  );
}
