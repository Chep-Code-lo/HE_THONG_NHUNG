import React from 'react';
import { Calculator, Zap, Info, TrendingDown, DollarSign } from 'lucide-react';
import { formatCurrency, formatNumber } from '../utils/formatters';

export default function EvnCalculatorCard({ billingData, accumulatedKwh }) {
  const kwh = billingData?.totalKwh ?? accumulatedKwh ?? 0;
  const subtotal = billingData?.subtotal ?? 0;
  const vat = billingData?.vat ?? 0;
  const total = billingData?.total ?? 0;
  const breakdown = billingData?.breakdown ?? [];

  return (
    <div className="max-w-5xl mx-auto bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 sm:p-7 shadow-sm space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3.5">
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400">
            <Calculator className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              Ước Tính Tiền Điện
              <span className="text-xs font-bold px-3 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                Sinh Hoạt
              </span>
            </h2>
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              Ước tính theo bảng giá mẫu đã cấu hình và tổng kWh tích lũy; chưa tách kỳ tháng.
            </p>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-50 dark:bg-slate-900/80 rounded-2xl p-5 border border-slate-200 dark:border-slate-700">
          <span className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
            Điện Năng Tích Lũy
          </span>
          <div className="text-2xl sm:text-3xl font-black text-blue-600 dark:text-blue-400 font-mono mt-1.5">
            {formatNumber(kwh, 3)} <span className="text-sm font-bold text-slate-500">kWh</span>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-900/80 rounded-2xl p-5 border border-slate-200 dark:border-slate-700">
          <span className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
            Tiền Điện Trước Thuế
          </span>
          <div className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-slate-200 font-mono mt-1.5">
            {formatCurrency(subtotal)}
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-amber-500/5 rounded-2xl p-5 border border-amber-300 dark:border-amber-700/60">
          <span className="text-xs sm:text-sm font-black text-amber-700 dark:text-amber-400 uppercase tracking-wider">
            Tổng Ước Tính (VAT mẫu 8%)
          </span>
          <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400 font-mono mt-1.5">
            {formatCurrency(total)}
          </div>
        </div>
      </div>

      {/* 6-Tier Breakdown Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full text-left text-sm sm:text-base border-collapse">
          <thead className="bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider border-b border-slate-200 dark:border-slate-700">
            <tr>
              <th className="py-3.5 px-4 text-sm font-bold">Bậc</th>
              <th className="py-3.5 px-4 text-sm font-bold">Khoảng Tiêu Thụ</th>
              <th className="py-3.5 px-4 text-sm font-bold text-right">Đơn Giá (đ/kWh)</th>
              <th className="py-3.5 px-4 text-sm font-bold text-right">Sản Lượng (kWh)</th>
              <th className="py-3.5 px-4 text-sm font-bold text-right">Thành Tiền (VNĐ)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {breakdown.map((b) => (
              <tr
                key={b.tier}
                className={`hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors ${
                  b.kwh > 0 ? 'text-slate-800 dark:text-slate-100 font-bold' : 'text-slate-400'
                }`}
              >
                <td className="py-3.5 px-4">
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm font-bold ${
                      b.kwh > 0
                        ? 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    {b.tier}
                  </span>
                </td>
                <td className="py-3.5 px-4 font-sans font-medium text-sm sm:text-base">{b.range}</td>
                <td className="py-3.5 px-4 text-right text-sm sm:text-base">{b.price.toLocaleString('vi-VN')}</td>
                <td className="py-3.5 px-4 text-right text-blue-600 dark:text-blue-400 font-bold text-sm sm:text-base">
                  {formatNumber(b.kwh, 2)}
                </td>
                <td className="py-3.5 px-4 text-right text-amber-600 dark:text-amber-400 font-bold text-sm sm:text-base">
                  {formatCurrency(b.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
