function numberFrom(...values) {
  for (const value of values) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }

  return 0;
}

export function getRelayState(device, telemetry) {
  const state = telemetry?.relay ?? device?.relay_state;
  return state === 'on' || state === 'off' ? state : 'unknown';
}

export function getConnectionState(device, isConnected) {
  const online = Boolean(isConnected && device?.status === 'online');

  return online
    ? {
        tone: 'emerald',
        label: 'Đang kết nối',
        description: 'Nhận dữ liệu thời gian thực'
      }
    : {
        tone: 'slate',
        label: 'Chưa kết nối',
        description: 'Chờ thiết bị gửi dữ liệu'
      };
}

export function getProtectionState(telemetry, thresholds) {
  if (!telemetry) {
    return {
      tone: 'slate',
      label: 'Chưa có dữ liệu',
      description: 'Chưa thể đánh giá trạng thái bảo vệ'
    };
  }

  const voltage = numberFrom(telemetry.v, telemetry.voltage);
  const current = numberFrom(telemetry.i, telemetry.current);
  const power = numberFrom(telemetry.p, telemetry.power);
  const underVoltage = numberFrom(thresholds?.under_voltage_v, 4.5);
  const overVoltage = numberFrom(thresholds?.over_voltage_v, 5.5);
  const overCurrent = numberFrom(thresholds?.over_current_a, 0.04);
  const overPower = numberFrom(thresholds?.over_power_w, 0.2);

  if (voltage < underVoltage) {
    return {
      tone: 'amber',
      label: 'Sụt áp · cảnh báo',
      description: 'Relay vẫn duy trì ON khi không có lỗi trip khác'
    };
  }

  if (voltage > overVoltage) {
    return {
      tone: 'rose',
      label: 'Quá áp · trip',
      description: 'Bảo vệ sẽ ngắt relay'
    };
  }

  if (current > overCurrent) {
    return {
      tone: 'rose',
      label: 'Quá dòng · trip',
      description: 'Bảo vệ sẽ ngắt relay'
    };
  }

  if (power > overPower) {
    return {
      tone: 'rose',
      label: 'Quá công suất · trip',
      description: 'Bảo vệ sẽ ngắt relay'
    };
  }

  if (current >= overCurrent * 0.75 || power >= overPower * 0.75) {
    return {
      tone: 'amber',
      label: 'Gần ngưỡng',
      description: 'Dòng điện hoặc công suất đạt ít nhất 75% ngưỡng bảo vệ'
    };
  }

  return {
    tone: 'emerald',
    label: 'Bảo vệ bình thường',
    description: 'Điện áp và tải đang trong ngưỡng an toàn'
  };
}
