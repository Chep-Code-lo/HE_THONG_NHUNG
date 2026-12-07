const DEVICE_MESSAGE_LABELS = Object.freeze({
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

function isUnderVoltageEvent(type) {
  return /(?:^|_)UNDER_?VOLTAGE(?:_|$)/.test(normalizeToken(type));
}

function isUnderVoltageRecovered(type) {
  const normalized = normalizeToken(type);
  return normalized === 'UNDERVOLTAGE_RECOVERED' || normalized === 'UNDER_VOLTAGE_RECOVERED';
}

function getEventSeverity(severity, type) {
  if (isUnderVoltageRecovered(type)) return 'INFO';
  if (isUnderVoltageEvent(type)) return 'WARNING';
  return normalizeToken(severity) || 'INFO';
}

function formatEventType(type) {
  const source = String(type ?? '').trim();
  return EVENT_TYPE_LABELS[normalizeToken(source)] || source || 'Sự kiện thiết bị';
}

function formatEventMessage(message, type) {
  const source = String(message ?? '').trim();
  return DEVICE_MESSAGE_LABELS[normalizeToken(source)] || source || formatEventType(type);
}

function presentEvent(event) {
  return {
    ...event,
    display_type: formatEventType(event?.type),
    display_message: formatEventMessage(event?.message, event?.type),
    display_severity: getEventSeverity(event?.severity, event?.type)
  };
}

module.exports = {
  formatEventMessage,
  formatEventType,
  getEventSeverity,
  presentEvent
};
