import React, { useState, useEffect } from 'react';
import { Zap, Lock, User, ArrowRight, Cpu, Activity } from 'lucide-react';
import { login } from '../utils/api';

export default function LoginPage({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const data = await login(username, password);
      onLoginSuccess(data.user, data.token);
    } catch (err) {
      setErrorMsg(err.message || 'Đăng nhập không thành công');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-slate-100 via-sky-50 to-indigo-100/80 p-4 sm:p-6 text-slate-800 font-sans relative overflow-hidden tech-grid">
      {/* Bright Soft Ambient Glowing Orbs */}
      <div className="absolute top-10 left-1/4 w-96 h-96 bg-cyan-300/30 rounded-full blur-3xl pointer-events-none animate-float-slow" />
      <div className="absolute bottom-10 right-1/4 w-96 h-96 bg-indigo-300/30 rounded-full blur-3xl pointer-events-none animate-float-reverse" />
      <div className="absolute top-1/2 right-10 w-80 h-80 bg-sky-200/40 rounded-full blur-3xl pointer-events-none animate-pulse" />

      {/* Floating Micro Tech Icons (Soft Pastel Colors) */}
      <div className="absolute top-16 left-16 text-blue-400/25 animate-float-slow hidden md:block">
        <Cpu className="w-12 h-12" />
      </div>
      <div className="absolute bottom-20 left-24 text-emerald-500/25 animate-float-reverse hidden md:block">
        <Activity className="w-10 h-10" />
      </div>
      <div className="absolute top-24 right-20 text-indigo-400/25 animate-float-slow hidden md:block">
        <Zap className="w-11 h-11" />
      </div>

      {/* Main Login Card - Bright Pure White Glassmorphism */}
      <div className="w-full max-w-md bg-white/95 backdrop-blur-2xl rounded-3xl border border-slate-200 shadow-2xl shadow-blue-500/10 relative overflow-hidden transition-all duration-300 hover:border-blue-300 hover:shadow-blue-500/20">
        {/* Animated Top Accent Shimmer Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-cyan-500 via-blue-600 via-indigo-600 to-cyan-500 animate-gradient-x" />

        <div className="p-7 sm:p-8 space-y-6">
          {/* Brand Header */}
          <div className="text-center space-y-3 relative">
            <div className="relative inline-flex items-center justify-center">
              <div className="absolute inset-0 rounded-2xl bg-cyan-400/30 blur-md animate-pulse" />
              <div className="relative flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 via-cyan-500 to-teal-500 text-white shadow-lg shadow-blue-500/30 animate-float-slow">
                <Zap className="w-7 h-7 fill-current" />
              </div>
            </div>

            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 mb-1.5 rounded-full bg-blue-50 border border-blue-200 text-[11px] font-bold text-blue-700">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span>HẠ TẦNG IOT SẴN SÀNG</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                POWER GUARDIAN
              </h1>
              <p className="text-xs font-semibold text-slate-500 tracking-wide mt-1">
                Hệ Thống Giám Sát & Bảo Vệ Điện DC
              </p>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4 relative">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tài Khoản Vận Hành
              </label>
              <div className="relative flex items-center">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Nhập tên đăng nhập"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all duration-200"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Mật Khẩu Bảo Mật
              </label>
              <div className="relative flex items-center">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all duration-200"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 animate-pulse">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-bold text-sm shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.98] animate-shimmer"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Đang xác thực bảo mật...
                </span>
              ) : (
                <>
                  <span>Đăng Nhập Quản Trị</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </button>
          </form>

        </div>
      </div>
    </div>
  );
}
