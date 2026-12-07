const ASCII_MESSAGE_LABELS = Object.freeze({
  'SUT AP': 'Sụt áp',
  'QUA AP': 'Quá áp',
  'QUA TAI': 'Quá tải',
  'GAN NGUONG': 'Gần ngưỡng',
  'BINH THUONG': 'Bình thường',
  'KHOI DONG': 'Khởi động',
  'LOI CAM BIEN': 'Lỗi cảm biến',
  'TAT TU XA': 'Tắt từ xa',
  'TAT BANG NUT': 'Tắt bằng nút',
  'DIEN AP DA PHUC HOI': 'Điện áp đã phục hồi'
});

const EVENT_TYPE_LABELS = Object.freeze({
  UNDERVOLTAGE_WARNING: 'Cảnh báo sụt áp',
  UNDER_VOLTAGE_WARNING: 'Cảnh báo sụt áp',
  UNDER_VOLTAGE_TRIP: 'Sự cố sụt áp',
  UNDERVOLTAGE_RECOVERED: 'Điện áp đã phục hồi',
  UNDER_VOLTAGE_RECOVERED: 'Điện áp đã phục hồi',
  PROTECTION_TRIP: 'Sự cố ngắt bảo vệ',
  TRIP: 'Sự cố bảo vệ'
});

function normalizeToken(value) {
  return String(value ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function isUnderVoltageRecovered(type) {
  const normalized = normalizeToken(type);
  return normalized === 'UNDERVOLTAGE_RECOVERED' || normalized === 'UNDER_VOLTAGE_RECOVERED';
}

export function getEventSeverity(event) {
  // Recovery is informational even if an older backend stored it as WARNING.
  if (isUnderVoltageRecovered(event?.type)) return 'INFO';
  if (event?.display_severity) return normalizeToken(event.display_severity);
  if (/(?:^|_)UNDER_?VOLTAGE(?:_|$)/.test(normalizeToken(event?.type))) {
    return 'WARNING';
  }
  return normalizeToken(event?.severity) || 'INFO';
}

export function getEventTypeLabel(event) {
  const source = String(event?.type ?? '').trim();
  return event?.display_type || EVENT_TYPE_LABELS[normalizeToken(source)] || source || 'Sự kiện thiết bị';
}

export function getEventMessageLabel(event) {
  if (event?.display_message) return event.display_message;
  const source = String(event?.message ?? '').trim();
  return ASCII_MESSAGE_LABELS[normalizeToken(source)] || source || getEventTypeLabel(event);
}
