export function formatCurrency(amount) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
}

export function formatNumber(num, decimals = 2) {
  if (num === null || num === undefined || isNaN(num)) return '0.00';
  return Number(num).toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

// Energy starts very small during a measurement. Keep enough precision for
// billing while capping floating-point noise at nine decimal places.
export function formatEnergyKwh(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '0,000000';

  return numeric.toLocaleString('vi-VN', {
    minimumFractionDigits: Math.abs(numeric) < 1 ? 6 : 3,
    maximumFractionDigits: 9
  });
}

export function toTimestampMs(timestamp) {
  const numeric = Number(timestamp);
  if (!Number.isFinite(numeric) || numeric <= 0) return NaN;
  return numeric > 10000000000 ? numeric : numeric * 1000;
}

export function formatTime(timestamp) {
  const milliseconds = toTimestampMs(timestamp);
  if (!Number.isFinite(milliseconds)) return '--:--:--';
  const d = new Date(milliseconds);
  return d.toLocaleTimeString('vi-VN', { hour12: false });
}

export function formatDateTime(timestamp) {
  const milliseconds = toTimestampMs(timestamp);
  if (!Number.isFinite(milliseconds)) return '--/--/---- --:--';
  const d = new Date(milliseconds);
  return d.toLocaleString('vi-VN', { hour12: false });
}
