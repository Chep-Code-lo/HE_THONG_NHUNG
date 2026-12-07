import React, { useState, useEffect, useRef } from 'react';
import EvnCalculatorCard from './components/EvnCalculatorCard';
import Navbar from './components/Navbar';
import LoginPage from './components/LoginPage';
import OverviewPage from './components/OverviewPage';
import ThresholdSettingsPage from './components/ThresholdSettingsPage';
import ReportsPage from './components/ReportsPage';
import {
  fetchBilling,
  fetchDeviceDetails,
  fetchRecentTelemetry,
  fetchEvents,
  fetchAuditLogs,
  logout, fetchSession, WS_URL
} from './utils/api';
import { getEventMessageLabel, getEventSeverity } from './utils/eventPresentation';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';

const DEVICE_ID = 'dev_8842';

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('pg_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('pg_theme') || 'light';
  });

  const [activeTab, setActiveTab] = useState('overview');

  const activeDeviceId = DEVICE_ID;
  const [device, setDevice] = useState(null);
  const [telemetry, setTelemetry] = useState(null);
  const [telemetryHistory, setTelemetryHistory] = useState([]);
  const [thresholds, setThresholds] = useState(null);
  const [billingData, setBillingData] = useState(null);
  const [events, setEvents] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [toast, setToast] = useState(null);

  const wsRef = useRef(null);
  const loadVersion = useRef(0);
  useEffect(() => {
    const expired = () => { setUser(null); localStorage.removeItem('pg_user'); };
    window.addEventListener('guardian-session-expired', expired);
    fetchSession().then(u => setUser(u)).catch(() => {});
    return () => window.removeEventListener('guardian-session-expired', expired);
  }, []);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('pg_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleLoginSuccess = (userData) => {
    setUser(userData);
    localStorage.setItem('pg_user', JSON.stringify(userData));

    showToast(`Xin chào ${userData.name}! Đăng nhập thành công.`, 'success');
  };

  const handleLogout = async () => {
    try { await logout(); } catch {}
    setUser(null);
    localStorage.removeItem('pg_user');
    localStorage.removeItem('pg_token');
    showToast('Đã đăng xuất khỏi phiên làm việc', 'info');
  };

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const loadAllData = async () => {
    const version = ++loadVersion.current;
    setBillingData(null); setTelemetry(null); setDevice(null); setTelemetryHistory([]);
    try {
      const [devDetail, recentTele, bill, evts, logs] = await Promise.all([
        fetchDeviceDetails(DEVICE_ID).catch(() => null),
        fetchRecentTelemetry(DEVICE_ID, 40).catch(() => []),
        fetchBilling(DEVICE_ID).catch(() => null),
        fetchEvents(DEVICE_ID, 40).catch(() => []),
        fetchAuditLogs(DEVICE_ID, 40).catch(() => [])
      ]);

      if (version !== loadVersion.current) return;
      if (devDetail) {
        setDevice(devDetail);
        setThresholds(devDetail.thresholds);
        if (devDetail.latest_telemetry) {
          setTelemetry(devDetail.latest_telemetry);
        }
      }

      setTelemetryHistory(recentTele || []);
      setBillingData(bill);
      setEvents(evts || []);
      setAuditLogs(logs || []);
    } catch (err) {
      showToast(err.message || 'Không tải được dữ liệu', 'danger');
    }
  };

  useEffect(() => {
    if (user) {
      loadAllData();
    }
  }, [user]);

  // WebSocket Live Updates
  useEffect(() => {
    if (!user) return;

    let disposed = false;
    let ws = null;
    let reconnectTimeout = null;

    const connectWebSocket = () => {
      if (disposed) return;
      try {
        ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onopen = () => {
          setIsConnected(true);
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);

            if (msg.type === 'TELEMETRY' && msg.deviceId === activeDeviceId) {
              setDevice(prev => prev ? { ...prev, status: 'online', last_seen_at: Date.now() } : prev);
              setTelemetry(msg.data);
              setTelemetryHistory((prev) => {
                const updated = [...prev, msg.data];
                return updated.slice(-50);
              });
            } else if (msg.type === 'EVENT' && msg.deviceId === activeDeviceId) {
              setEvents((prev) => [msg.data, ...prev].slice(0, 100));
              const severity = getEventSeverity(msg.data);
              const toastType = severity === 'CRITICAL'
                ? 'danger'
                : severity === 'WARNING'
                  ? 'warning'
                  : 'success';
              const icon = toastType === 'danger' ? '🚨' : toastType === 'warning' ? '⚠️' : '✅';
              const fallback = toastType === 'danger'
                ? 'Sự cố bảo vệ kích hoạt!'
                : toastType === 'warning'
                  ? 'Có cảnh báo vận hành mới.'
                  : 'Thiết bị đã trở lại trạng thái bình thường.';
              showToast(
                `${icon} ${getEventMessageLabel(msg.data) || fallback}`,
                toastType
              );
            } else if (msg.type === 'STATE_CHANGE' && msg.deviceId === activeDeviceId) {
              setDevice((prev) => prev ? { ...prev, relay_state: msg.relayState } : prev);
              setTelemetry((prev) => prev ? { ...prev, relay: msg.relayState } : prev);
            } else if (msg.type === 'CMD_ACK' && msg.deviceId === activeDeviceId) {
              showToast(
                msg.data.status === 'OK' ? 'Thiết bị đã xác nhận áp dụng lệnh.' : ({ ERROR_TIME_NOT_SYNCED: 'Thiết bị chưa đồng bộ giờ NTP. Kiểm tra Internet của ESP32.', ERROR_EXPIRED: 'Lệnh hết hạn hoặc đồng hồ thiết bị lệch giờ.', ERROR_REPLAY: 'Thiết bị từ chối lệnh có mã cũ. Kiểm tra giờ máy chủ.', BLOCKED_PROTECTION: 'Relay bị khóa bởi bảo vệ tải.', TIMEOUT: 'Chưa nhận phản hồi thiết bị sau 30 giây. Kiểm tra Serial và kết nối MQTT.' }[msg.data.status] || `Thiết bị chưa áp dụng lệnh: ${msg.data.status}`),
                msg.data.status === 'OK' ? 'success' : 'danger'
              );
              fetchAuditLogs(activeDeviceId).then(setAuditLogs).catch(() => {});
            } else if (msg.type === 'THRESHOLDS_UPDATED' && msg.deviceId === activeDeviceId) {
              setThresholds(msg.thresholds);
            } else if (msg.type === 'DEVICE_STATUS' && msg.deviceId === activeDeviceId) {
              setDevice((prev) => prev ? { ...prev, status: msg.status } : prev);
            }
          } catch (e) {
            console.error('Error parsing WS message:', e);
          }
        };

        ws.onclose = () => {
          setIsConnected(false);
          if (!disposed) reconnectTimeout = setTimeout(connectWebSocket, 3000);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch (err) {
        reconnectTimeout = setTimeout(connectWebSocket, 3000);
      }
    };

    connectWebSocket();

    return () => {
      disposed = true;
      if (ws) { ws.onclose = null; ws.close(); }
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, [user, activeDeviceId]);

  useEffect(() => {
    if (!user || !activeDeviceId) return;
    let disposed = false;
    const refresh = () => fetchBilling(activeDeviceId).then(b => { if (!disposed) setBillingData(b); }).catch(() => {});
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => { disposed = true; clearInterval(timer); };
  }, [user, activeDeviceId]);

  if (!user) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="guardian-shell min-h-screen text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200 selection:bg-blue-600 selection:text-white">
      {/* Navbar with Tab Navigation & Profile */}
      <Navbar
        device={device}
        isConnected={isConnected}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 lg:px-6 py-6">
        {activeTab !== 'overview' && (
          <section className="mb-6 flex flex-col gap-2">
            <p className="eyebrow">POWER GUARDIAN / DC MONITOR</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {activeTab === 'thresholds' ? 'Cài đặt bảo vệ' : activeTab === 'billing' ? 'Ước tính tiền điện' : 'Lịch sử vận hành'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {device?.room || 'Theo dõi nguồn DC theo thời gian thực'}
            </p>
          </section>
        )}

        {activeTab === 'overview' && (
          <OverviewPage
            device={device}
            telemetry={telemetry}
            thresholds={thresholds}
            telemetryHistory={telemetryHistory}
            isConnected={isConnected}
            onRelayChangeSuccess={(nextState) => {
              showToast(`Đã gửi yêu cầu ${nextState === 'on' ? 'bật' : 'ngắt'} relay; đang chờ thiết bị.`, 'info');
            }}
            onOpenThresholds={() => setActiveTab('thresholds')}
          />
        )}

        {activeTab === 'billing' && (
          <EvnCalculatorCard billingData={billingData} accumulatedKwh={telemetry?.e} />
        )}

        {/* Tab 3: Detailed Safety Thresholds Settings */}
        {activeTab === 'thresholds' && (
          <div className="animate-in fade-in duration-200">
            <ThresholdSettingsPage
              device={device}
              currentThresholds={thresholds}
              onSaved={(newThresholds) => {
                setThresholds(newThresholds);
                showToast('Đã lưu cấu hình ngưỡng an toàn', 'success');
              }}
            />
          </div>
        )}

        {/* Tab 4: Reports & Excel Export */}
        {activeTab === 'reports' && (
          <div className="animate-in fade-in duration-200">
            <ReportsPage
              device={device}
              events={events}
              auditLogs={auditLogs}
            />
          </div>
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-in slide-in-from-bottom-4 duration-300">
          <div
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border shadow-xl backdrop-blur-md text-xs font-bold ${
              toast.type === 'danger'
                ? 'bg-rose-50 dark:bg-rose-950/90 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200'
                : toast.type === 'warning'
                ? 'bg-amber-50 dark:bg-amber-950/90 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                : 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {toast.type === 'danger' ? (
              <ShieldAlert className="w-4 h-4 text-rose-600 flex-shrink-0" />
            ) : toast.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

    </div>
  );
}
