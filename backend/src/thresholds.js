// API/MQTT lưu điện áp theo V, dòng theo A và công suất theo W.
// UI hiển thị dòng theo mA và công suất theo mW.
const ranges = {
  under_voltage_v: [0.01, 15.99],
  over_voltage_v: [0.02, 16.0],
  over_current_a: [0.00001, 3.2],
  over_power_w: [0.00001, 83.2],
  trip_delay_ms: [0, 5000]
};

function validateThresholds(input) {
  if (!input || Array.isArray(input) || typeof input !== 'object') {
    throw new Error('Cấu hình không hợp lệ');
  }

  if (Object.keys(input).some(k => !Object.hasOwn(ranges, k))) {
    throw new Error('Chỉ cho phép đặt ngưỡng sụt áp, quá áp, dòng, công suất và thời gian trễ');
  }

  const result = {};
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const n = input[key];
    if (
      typeof n !== 'number' ||
      !Number.isFinite(n) ||
      n < min ||
      n > max ||
      (key === 'trip_delay_ms' && !Number.isInteger(n))
    ) {
      throw new Error(`${key}: giá trị phải nằm trong ${min}–${max}`);
    }
    result[key] = n;
  }

  if (result.under_voltage_v >= result.over_voltage_v) {
    throw new Error('Ngưỡng sụt áp phải nhỏ hơn ngưỡng quá áp');
  }

  return result;
}

module.exports = { validateThresholds };
