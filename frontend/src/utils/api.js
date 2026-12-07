function trimTrailingSlash(value) {
  if (!value) return '';
  return value.replace(/\/+$/, '');
}

function resolveHttpBase(value, fallback) {
  const normalized = trimTrailingSlash(value);
  if (!normalized) return fallback;
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
    return normalized;
  }
  return normalized.startsWith('/') ? normalized : `/${normalized}`;
}

function resolveWsUrl(value) {
  const normalized = trimTrailingSlash(value);
  if (normalized) {
    if (normalized.startsWith('ws://') || normalized.startsWith('wss://')) {
      return normalized;
    }
    if (typeof window === 'undefined') {
      return normalized;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const path = normalized.startsWith('/') ? normalized : `/${normalized}`;
    return `${protocol}//${window.location.host}${path}`;
  }

  if (typeof window === 'undefined') {
    return 'ws://localhost/ws';
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

async function requestJson(url, options = {}, defaultErrorMessage, networkErrorMessage) {
  let res;

  try {
    res = await fetch(url, { ...options, credentials: 'same-origin' });
  } catch (error) {
    const message = error instanceof TypeError
      ? networkErrorMessage
      : error.message;
    throw new Error(message || 'Không thể kết nối tới máy chủ');
  }

  if (!res.ok) {
    if (res.status === 401 && !url.endsWith('/auth/login')) window.dispatchEvent(new Event('guardian-session-expired'));
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || defaultErrorMessage);
  }

  return res.json();
}

export const API_BASE = resolveHttpBase(import.meta.env.VITE_API_BASE, '/api');
export const WS_URL = resolveWsUrl(import.meta.env.VITE_WS_URL);
export const SIMULATOR_API = resolveHttpBase(import.meta.env.VITE_SIMULATOR_API, '/simulator-api');

export async function login(username, password) {
  return requestJson(
    `${API_BASE}/auth/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    },
    'Đăng nhập thất bại',
    'Không thể kết nối tới API đăng nhập. Kiểm tra cấu hình deploy, HTTPS và reverse proxy.'
  );
}

export async function fetchDeviceDetails(id) {
  return requestJson(
    `${API_BASE}/devices/${id}`,
    {},
    'Không thể tải chi tiết thiết bị',
    'Không thể kết nối tới API chi tiết thiết bị.'
  );
}

export async function fetchRecentTelemetry(id, limit = 40) {
  return requestJson(
    `${API_BASE}/devices/${id}/telemetry/recent?limit=${limit}`,
    {},
    'Không thể tải dữ liệu đo lường',
    'Không thể kết nối tới API dữ liệu đo lường.'
  );
}

export async function fetchEvents(id, limit = 40) {
  return requestJson(
    `${API_BASE}/devices/${id}/events?limit=${limit}`,
    {},
    'Không thể tải nhật ký sự cố',
    'Không thể kết nối tới API nhật ký sự cố.'
  );
}

export async function fetchAuditLogs(id, limit = 40) {
  return requestJson(
    `${API_BASE}/devices/${id}/audit?limit=${limit}`,
    {},
    'Không thể tải nhật ký bảo mật',
    'Không thể kết nối tới API nhật ký bảo mật.'
  );
}

export async function setRelayState(id, state) {
  return requestJson(
    `${API_BASE}/devices/${id}/relay`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state })
    },
    'Lỗi gửi lệnh điều khiển relay',
    'Không thể kết nối tới API điều khiển relay.'
  );
}

export async function updateThresholds(id, thresholds) {
  return requestJson(
    `${API_BASE}/devices/${id}/thresholds`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(thresholds)
    },
    'Lỗi cập nhật ngưỡng bảo vệ',
    'Không thể kết nối tới API cập nhật ngưỡng bảo vệ.'
  );
}

export function getExcelExportUrl(id) {
  return `${API_BASE}/devices/${id}/export-excel`;
}

// Simulator API calls
export async function injectFault(type) {
  return requestJson(
    `${SIMULATOR_API}/fault`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type })
    },
    'Không thể kích hoạt tình huống lỗi mô phỏng',
    'Không thể kết nối tới Simulator API.'
  );
}

export async function manualRelaySwitch(state) {
  return requestJson(
    `${SIMULATOR_API}/relay-manual`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state })
    },
    'Không thể điều khiển relay thủ công trên simulator',
    'Không thể kết nối tới Simulator API.'
  );
}

export async function logout() {
  return requestJson(`${API_BASE}/auth/logout`, { method: 'POST' }, 'Không thể đăng xuất', 'Mất kết nối');
}
export async function fetchSession() { return requestJson(`${API_BASE}/auth/me`, {}, 'Hết phiên đăng nhập', 'Mất kết nối'); }

export async function fetchBilling(id) { return requestJson(`${API_BASE}/devices/${id}/billing`, {}, 'Không tải được tiền điện', 'Mất kết nối máy chủ'); }
