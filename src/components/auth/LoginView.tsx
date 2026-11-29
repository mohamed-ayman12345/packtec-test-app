import React, { useState } from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Layers,
  Sparkles,
  Zap,
  Gauge,
  Check,
  Leaf,
} from 'lucide-react';
import { User } from '../../types';
import { PackTecLogo } from '../common/PackTecLogo';

interface LoginViewProps {
  onLogin: (user: User) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin }) => {
  const [email, setEmail] = useState('mohamed.ayman@packtec-eg.com');
  const [password, setPassword] = useState('••••••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      setError('يرجى إدخال البريد الإلكتروني للعمل / Please enter work email');
      return;
    }
    setIsLoading(true);
    setError(null);
    setTimeout(() => {
      setIsLoading(false);
      onLogin({
        name: 'Mohamed Ayman',
        email,
        role: 'Admin',
        initials: 'MA',
      });
    }, 400);
  };

  const handleDemoLogin = (role: 'admin' | 'planner' | 'sales') => {
    setIsLoading(true);
    setError(null);
    setTimeout(() => {
      setIsLoading(false);
      if (role === 'admin') {
        onLogin({
          name: 'Mohamed Ayman',
          email: 'mohamed.ayman@packtec-eg.com',
          role: 'Admin',
          initials: 'MA',
        });
      } else if (role === 'planner') {
        onLogin({
          name: 'Hassan Maher',
          email: 'hassan.maher@packtec-eg.com',
          role: 'Plant Planner',
          initials: 'HM',
        });
      } else {
        onLogin({
          name: 'Ahmed Naguib',
          email: 'ahmed.naguib@packtec-eg.com',
          role: 'Sales Manager',
          initials: 'AN',
        });
      }
    }, 300);
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col lg:flex-row relative overflow-hidden selection:bg-emerald-500 selection:text-white">
      {/* FULL SCREEN BACKGROUND IMAGE: Paper Converting Lines & Luxury Bags Branded with Pack-tec Logo */}
      <div className="absolute inset-0 z-0">
        <img
          src="/src/assets/images/packtec_branded_bags_1793254838453.jpg"
          alt="Pack-tec Converting Machines and Branded Paper Bags"
          className="w-full h-full object-cover object-center scale-100 transition-transform duration-10000 hover:scale-103"
          referrerPolicy="no-referrer"
        />
        {/* Soft, light translucent gradient so the image shines through vividly */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#070B14]/85 via-[#070B14]/30 to-[#070B14]/50 lg:bg-gradient-to-r lg:from-[#070B14]/60 lg:via-transparent lg:to-[#070B14]/70 pointer-events-none" />
        <div className="absolute inset-0 bg-emerald-950/10 mix-blend-multiply pointer-events-none" />
      </div>

      {/* LEFT/MAIN SHOWCASE: High-Speed Paper Converting & Luxury Bags Info */}
      <div className="relative flex-1 min-h-[480px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-14 z-10 overflow-hidden">
        {/* Top Header: Official Brand Logo floating completely free with NO white box */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="transition-transform duration-300 hover:scale-102 drop-shadow-lg">
            <PackTecLogo size="lg" variant="dark" />
          </div>

          <div className="hidden sm:inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-950/50 backdrop-blur-xs border border-white/15 text-xs font-semibold text-emerald-300 shadow-xl">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/80" />
            <span>12 High-Speed Paper Converting Lines Active</span>
          </div>
        </div>

        {/* Dynamic Motion & Power Showcase */}
        <div className="relative z-10 my-auto py-8 max-w-xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-bold mb-4 shadow-lg backdrop-blur-xs">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>قوة الماكينات الصناعية الذكية وفخامة الأكياس الورقية بشعار باك تك</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-[1.18] drop-shadow-xl text-balance">
            Next-Gen Paper Converting &amp; Packaging ERP
          </h1>

          <p className="text-sm sm:text-base text-slate-200 mt-4 leading-relaxed font-normal bg-slate-950/50 backdrop-blur-xs p-4 rounded-2xl border border-white/10 shadow-lg">
            منظومة التحكم المركزية لخطوط تشكيل وتصنيع الأكياس الورقية الفاخرة، إدارة خطوط الطباعة الفليكسو، ومتابعة طلبيات الكرافت والتصدير بأعلى كفاءة ودقة صناعية.
          </p>

          {/* Machine Power & Industrial Metric Badges (Light frosted glass for maximum photo visibility) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-7">
            <div className="p-3.5 rounded-2xl bg-slate-950/50 backdrop-blur-xs border border-white/15 hover:border-emerald-500/60 hover:-translate-y-0.5 transition-all group shadow-xl">
              <div className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-emerald-400" />
                <span>Line Speed</span>
              </div>
              <div className="text-xl font-black font-mono text-white mt-1 group-hover:text-emerald-300 transition-colors">
                450 <span className="text-xs text-slate-400 font-sans">Bags/m</span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950/50 backdrop-blur-xs border border-white/15 hover:border-amber-500/60 hover:-translate-y-0.5 transition-all group shadow-xl">
              <div className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Converting</span>
              </div>
              <div className="text-xl font-black font-mono text-white mt-1 group-hover:text-amber-300 transition-colors">
                100% <span className="text-xs text-slate-400 font-sans">Servo</span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950/50 backdrop-blur-xs border border-white/15 hover:border-blue-500/60 hover:-translate-y-0.5 transition-all group shadow-xl">
              <div className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-blue-400" />
                <span>Grammage</span>
              </div>
              <div className="text-xl font-black font-mono text-white mt-1 group-hover:text-blue-300 transition-colors">
                70-130 <span className="text-xs text-slate-400 font-sans">GSM</span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950/50 backdrop-blur-xs border border-white/15 hover:border-teal-500/60 hover:-translate-y-0.5 transition-all group shadow-xl">
              <div className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                <Leaf className="w-4 h-4 text-teal-400" />
                <span>Eco Standard</span>
              </div>
              <div className="text-xl font-black font-mono text-white mt-1 group-hover:text-teal-300 transition-colors">
                FSC <span className="text-xs text-slate-400 font-sans">Certified</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Paper Products Strip */}
        <div className="relative z-10 hidden sm:flex items-center gap-4 text-xs text-slate-200 pt-4 border-t border-white/15 font-semibold">
          <div className="flex items-center gap-1.5 bg-slate-950/50 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-white/10">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Flat Handle Bags</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-950/50 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-white/10">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>Twist Cord Luxury Bags</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-950/50 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-white/10">
            <span className="w-2 h-2 rounded-full bg-teal-400" />
            <span>SOS Block Bottom Sacks</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-950/50 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-white/10">
            <span className="w-2 h-2 rounded-full bg-indigo-400" />
            <span>8-Color Flexo Print</span>
          </div>
        </div>
      </div>

      {/* RIGHT SIDE: Light Translucent Glass Authentication Panel (خفيف البلوري علشان الصورة تبان) */}
      <div className="w-full lg:w-[490px] xl:w-[540px] bg-[#0A1120]/70 lg:bg-[#0A1120]/75 backdrop-blur-sm border-t lg:border-t-0 lg:border-l border-white/15 p-6 sm:p-10 lg:p-12 flex flex-col justify-between relative z-20 shadow-2xl shadow-black/70">
        {/* Luminous emerald-teal accent bar on top */}
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600 shadow-sm shadow-emerald-500/50" />

        {/* Panel Content */}
        <div>
          {/* Header Bar */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-xs shadow-emerald-400/80 animate-pulse" />
              <span className="text-xs font-mono font-bold tracking-wider text-slate-300 uppercase">
                SECURE AUTHENTICATION
              </span>
            </div>
            <span className="text-[11px] font-mono text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-0.5 rounded-full font-semibold">
              Enterprise v2026.10
            </span>
          </div>

          {/* Official Pack-tec Logo (Direct authentic graphic render, NO white box) */}
          <div className="mb-6 flex flex-col items-center justify-center text-center">
            <div className="p-2 transition-transform duration-300 hover:scale-103 drop-shadow-md">
              <PackTecLogo size="lg" variant="dark" />
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300 uppercase tracking-wider mt-1.5">
              <span>شركة باك تك لتشكيل وتصنيع الورق</span>
              <span>·</span>
              <span className="text-emerald-400">Planning System</span>
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight text-center drop-shadow-md">
            تسجيل الدخول للمنظومة
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5 text-center font-normal">
            ادخل بياناتك للوصول إلى لوحة تخطيط ومتابعة خطوط الإنتاج والطلبيات
          </p>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="mt-7 space-y-4.5">
            {error && (
              <div className="p-3.5 bg-red-950/80 border border-red-500/50 rounded-xl text-xs text-red-200 flex items-center gap-2.5 animate-in fade-in font-medium backdrop-blur-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="p-3.5 bg-emerald-950/80 border border-emerald-500/50 rounded-xl text-xs text-emerald-200 flex items-center gap-2.5 animate-in fade-in font-medium backdrop-blur-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{infoMessage}</span>
              </div>
            )}

            {/* Work Email Address */}
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                Work Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="mohamed.ayman@packtec-eg.com"
                  className="w-full pl-10 pr-4 py-3 bg-[#060B14]/80 border border-slate-600/70 rounded-xl text-sm text-white placeholder-slate-400 focus:bg-[#060B14] focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 transition-all font-medium"
                  required
                />
              </div>
            </div>

            {/* Password Field with Eye Toggle */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-200">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setInfoMessage('يرجى التواصل مع مسؤول تكنولوجيا المعلومات (IT) لإعادة تعيين كلمة المرور.')}
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-bold transition-colors cursor-pointer"
                >
                  Forgot?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full pl-10 pr-10 py-3 bg-[#060B14]/80 border border-slate-600/70 rounded-xl text-sm text-white placeholder-slate-400 focus:bg-[#060B14] focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 transition-all font-mono"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-500 bg-[#060B14] border-slate-600 focus:ring-emerald-500"
                />
                <span className="text-xs text-slate-300 font-medium">Remember credentials</span>
              </label>

              <span className="text-xs text-emerald-400 font-bold flex items-center gap-1 bg-emerald-950/70 px-2.5 py-0.5 rounded-md border border-emerald-500/40">
                <Check className="w-3.5 h-3.5" />
                <span>SSL Encrypted</span>
              </span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 active:scale-[0.99] text-white font-extrabold rounded-xl shadow-lg shadow-emerald-950/60 flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-70 group mt-2"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <span className="text-sm">Sign In to Pack-tec Platform</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>

          {/* 1-Click Instant Role Presets */}
          <div className="mt-7 pt-5 border-t border-white/15">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300 text-center mb-3">
              1-Click Instant Role Presets
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => handleDemoLogin('admin')}
                className="py-2.5 px-2 bg-slate-950/60 hover:bg-slate-900/90 text-slate-200 border border-white/10 hover:border-emerald-500/50 rounded-xl text-xs font-semibold text-center transition-all cursor-pointer group shadow-sm backdrop-blur-xs"
              >
                <div className="font-bold text-white group-hover:text-emerald-300 transition-colors">
                  IT Admin
                </div>
                <div className="text-[10px] text-slate-300 truncate">Mohamed A.</div>
              </button>

              <button
                type="button"
                onClick={() => handleDemoLogin('planner')}
                className="py-2.5 px-2 bg-slate-950/60 hover:bg-slate-900/90 text-slate-200 border border-white/10 hover:border-emerald-500/50 rounded-xl text-xs font-semibold text-center transition-all cursor-pointer group shadow-sm backdrop-blur-xs"
              >
                <div className="font-bold text-white group-hover:text-emerald-300 transition-colors">
                  Plant Planner
                </div>
                <div className="text-[10px] text-slate-300 truncate">Hassan M.</div>
              </button>

              <button
                type="button"
                onClick={() => handleDemoLogin('sales')}
                className="py-2.5 px-2 bg-slate-950/60 hover:bg-slate-900/90 text-slate-200 border border-white/10 hover:border-emerald-500/50 rounded-xl text-xs font-semibold text-center transition-all cursor-pointer group shadow-sm backdrop-blur-xs"
              >
                <div className="font-bold text-white group-hover:text-emerald-300 transition-colors">
                  Sales Mgr
                </div>
                <div className="text-[10px] text-slate-300 truncate">Ahmed N.</div>
              </button>
            </div>
          </div>
        </div>

        {/* Panel Footer */}
        <div className="pt-6 border-t border-white/15 flex items-center justify-between text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Industrial Encrypted Portal</span>
          </div>
          <div className="text-right font-medium">
            © 2026 Pack-tec Industries. All rights reserved.
          </div>
        </div>
      </div>
    </div>
  );
};
