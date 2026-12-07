import React from 'react';
import MetricCard from './MetricCard';
import {
  Zap,
  Activity,
  Flame,
  Radio,
  Gauge
} from 'lucide-react';
import { formatEnergyKwh, formatNumber } from '../utils/formatters';

export default function RealtimeGauges({ telemetry, thresholds }) {
  const v_bus = telemetry?.v ?? 0;
  const i = telemetry?.i ?? 0.0;
  const p = telemetry?.p ?? 0.0;
  const rssi = telemetry?.rssi ?? -100;

  const underVoltage = thresholds?.under_voltage_v ?? 4.5;
  const overVoltage = thresholds?.over_voltage_v ?? 5.5;
  const overCurrent = thresholds?.over_current_a || 0.04;
  const overPower = thresholds?.over_power_w || 0.2;

  if (!telemetry) return <div className="guardian-panel p-10 text-center text-slate-500">Chưa có dữ liệu đo từ thiết bị.</div>;

  // Bus Voltage
  const vProgress = Math.min((v_bus / overVoltage) * 100, 100);
  const hasUnderVoltage = v_bus < underVoltage;
  const hasOverVoltage = v_bus > overVoltage;
  const vStatus = (hasUnderVoltage || hasOverVoltage) ? 'danger' : 'normal';
  const vColor = vStatus === 'danger' ? 'rose' : 'blue';

  // Current
  const iProgress = (i / overCurrent) * 100;
  const iStatus = i > overCurrent ? 'danger' : i >= overCurrent * 0.75 ? 'warning' : 'normal';
  const iColor = iStatus === 'danger' ? 'rose' : iStatus === 'warning' ? 'amber' : 'emerald';

  // Power
  const pProgress = (p / overPower) * 100;
  const pStatus = p > overPower ? 'danger' : p >= overPower * 0.75 ? 'warning' : 'normal';
  const pColor = pStatus === 'danger' ? 'rose' : pStatus === 'warning' ? 'amber' : 'purple';

  // WiFi Signal
  const wifiProgress = Math.min(Math.max((rssi + 100) * 1.5, 15), 100);

  return (
    <div className="grid grid-cols-2 gap-3 font-sans sm:grid-cols-3 xl:grid-cols-5">
      {/* 1. Bus Voltage */}
      <MetricCard
        title="Điện Áp Bus (V_bus)"
        value={formatNumber(v_bus, 2)}
        unit="V"
        icon={Zap}
        color={vColor}
        subValue={`Ngưỡng: ${underVoltage}–${overVoltage}V`}
        status={vStatus}
        statusLabel={hasUnderVoltage ? 'SỤT ÁP' : hasOverVoltage ? 'QUÁ ÁP' : undefined}
        progress={vProgress}
      />

      {/* 2. Load Current */}
      <MetricCard
        title="Dòng Tải DC (I)"
        value={formatNumber(i, 2)}
        unit="A"
        icon={Activity}
        color={iColor}
        subValue={`Ngưỡng Trip: ${overCurrent}A`}
        status={iStatus}
        statusLabel={iStatus === 'danger' ? 'QUÁ DÒNG' : iStatus === 'warning' ? 'GẦN NGƯỠNG' : undefined}
        progress={iProgress}
      />

      {/* 3. Active Power */}
      <MetricCard
        title="Công Suất Tiêu Thụ (P)"
        value={formatNumber(p, 2)}
        unit="W"
        icon={Flame}
        color={pColor}
        subValue={`Công suất max: ${overPower}W`}
        status={pStatus}
        statusLabel={pStatus === 'danger' ? 'QUÁ CÔNG SUẤT' : pStatus === 'warning' ? 'GẦN NGƯỠNG' : undefined}
        progress={pProgress}
      />

      <MetricCard
        title="Điện Năng Tiêu Thụ (E)"
        value={formatEnergyKwh(telemetry?.e ?? telemetry?.energy_kwh ?? 0)}
        unit="kWh"
        icon={Gauge}
        color="cyan"
        subValue="Tổng điện năng dùng để ước tính tiền điện"
        valueMarquee
      />

      {/* 6. Wi-Fi Signal */}
      <MetricCard
        title="Sóng Wi-Fi ESP32"
        value={rssi}
        unit="dBm"
        icon={Radio}
        color="emerald"
        subValue="Cường độ tín hiệu Wi-Fi"
        progress={wifiProgress}
      />
    </div>
  );
}
