import React, { useState } from 'react';
import {
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Layers,
  Sparkles,
  Zap,
  Gauge,
  Check,
  Leaf,
  User as UserIcon,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  Globe,
} from 'lucide-react';
import { PackTecLogo } from '../common/PackTecLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';
import brandedBagsBg from '../../assets/images/packtec_branded_bags_1793254838453.jpg';

export const LoginView: React.FC = () => {
  const {
    signInWithUsernameOrEmail,
    signInWithGoogle,
    requestPasswordReset,
    isSigningIn,
    authError,
    authNotice,
    clearAuthFeedback,
  } = useAuth();
  const { language, toggleLanguage, t, isRTL } = useLanguage();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await signInWithUsernameOrEmail(identifier, password);
  };

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col lg:flex-row relative overflow-hidden selection:bg-emerald-500 selection:text-white">
      {/* FULL SCREEN BACKGROUND IMAGE */}
      <div className="absolute inset-0 z-0">
        <img
          src={brandedBagsBg}
          alt="Pack-tec Converting Machines and Branded Paper Bags"
          className="w-full h-full object-cover object-center scale-100 transition-transform duration-10000 hover:scale-103"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070B14]/85 via-[#070B14]/30 to-[#070B14]/50 lg:bg-gradient-to-r lg:from-[#070B14]/60 lg:via-transparent lg:to-[#070B14]/70 pointer-events-none" />
        <div className="absolute inset-0 bg-emerald-950/10 mix-blend-multiply pointer-events-none" />
      </div>

      {/* LEFT/MAIN SHOWCASE */}
      <div className="relative flex-1 min-h-[420px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-14 z-10 overflow-hidden">
        <div className="relative z-10 flex items-center justify-between">
          <div className="transition-transform duration-300 hover:scale-102 drop-shadow-lg">
            <PackTecLogo size="lg" variant="dark" />
          </div>

          <div className="hidden sm:inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-950/50 backdrop-blur-xs border border-white/15 text-xs font-semibold text-emerald-300 shadow-xl">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/80" />
            <span>Production Converting &amp; Planning Suite</span>
          </div>
        </div>

        <div className="relative z-10 my-auto py-8 max-w-xl">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-bold mb-4 shadow-lg backdrop-blur-xs">
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>منظومة تشغيل خطوط تصنيع وتشكيل الأكياس الورقية — باك تك</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-[1.18] drop-shadow-xl text-balance">
            Next-Gen Paper Converting &amp; Packaging ERP
          </h1>

          <p className="text-sm sm:text-base text-slate-200 mt-4 leading-relaxed font-normal bg-slate-950/50 backdrop-blur-xs p-4 rounded-2xl border border-white/10 shadow-lg">
            منظومة التحكم المركزية لخطوط تشكيل وتصنيع الأكياس الورقية، إدارة طلبيات خدمة العملاء، جدولة خطوط الطباعة الفليكسو، والمخازن والتصدير بشكل حي ومباشر.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-7">
            <div className="p-3.5 rounded-2xl bg-slate-950/50 backdrop-blur-xs border border-white/15 hover:border-emerald-500/60 hover:-translate-y-0.5 transition-all group shadow-xl">
              <div className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-emerald-400" />
                <span>Converting</span>
              </div>
              <div className="text-xl font-black font-mono text-white mt-1 group-hover:text-emerald-300 transition-colors">
                29 <span className="text-xs text-slate-400 font-sans">Lines</span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-950/50 backdrop-blur-xs border border-white/15 hover:border-amber-500/60 hover:-translate-y-0.5 transition-all group shadow-xl">
              <div className="text-xs text-slate-300 font-semibold flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Drive Control</span>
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
                45-130 <span className="text-xs text-slate-400 font-sans">GSM</span>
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

      {/* RIGHT SIDE: Username / Email & Password Authentication Panel */}
      <div className="w-full lg:w-[490px] xl:w-[540px] bg-[#0A1120]/85 lg:bg-[#0A1120]/88 backdrop-blur-md border-t lg:border-t-0 lg:border-l border-white/15 p-6 sm:p-10 lg:p-12 flex flex-col justify-between relative z-20 shadow-2xl shadow-black/70">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600 shadow-sm shadow-emerald-500/50" />

        <div className="my-auto">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-xs shadow-emerald-400/80 animate-pulse" />
              <span className="text-xs font-mono font-bold tracking-wider text-slate-300 uppercase">
                RBAC CREDENTIAL PORTAL
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-0.5 rounded-full font-semibold">
                {t('app.brand', 'Pack-tec ERP')}
              </span>
              <button
                type="button"
                onClick={toggleLanguage}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 border border-white/15 text-[11px] font-bold text-slate-200 hover:text-emerald-300 cursor-pointer"
                title={t('common.language', 'Language')}
              >
                <Globe className="w-3 h-3 text-emerald-400" />
                <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
              </button>
            </div>
          </div>

          <div className="mb-6 flex flex-col items-center justify-center text-center">
            <div className="p-2 transition-transform duration-300 hover:scale-103 drop-shadow-md">
              <PackTecLogo size="lg" variant="dark" />
            </div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300 uppercase tracking-wider mt-1.5">
              <span>{t('app.subtitle', 'شركة باك تك لتشكيل وتصنيع الورق')}</span>
              <span>·</span>
              <span className="text-emerald-400">{t('nav.planningSystem', 'Planning System')}</span>
            </div>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight text-center drop-shadow-md">
            {t('auth.signInTitle', 'Sign In to System')}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-2 text-center font-normal leading-relaxed">
            {t('auth.signInSubtitle', 'Enter your username or email and password to access your department workspace.')}
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {authError && (
              <div className="p-3.5 bg-red-950/80 border border-red-500/50 rounded-xl text-xs text-red-200 flex items-center gap-2.5 font-medium backdrop-blur-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{authError}</span>
              </div>
            )}

            {authNotice && (
              <div className="p-3.5 bg-emerald-950/80 border border-emerald-500/50 rounded-xl text-xs text-emerald-200 flex items-center gap-2.5 font-medium backdrop-blur-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{authNotice}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Username or Email / اسم المستخدم أو البريد
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (authError || authNotice) clearAuthFeedback();
                  }}
                  placeholder="username or user@packtec-eg.com"
                  autoComplete="username"
                  required
                  className="w-full pl-10 pr-4 py-3 bg-slate-950/70 border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-400 transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-300">
                  Password / كلمة المرور
                </label>
                <button
                  type="button"
                  onClick={() => requestPasswordReset(identifier)}
                  className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer flex items-center gap-1"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>{t('auth.resetPassword', 'Reset / Set Password')}</span>
                </button>
              </div>
              <div className="relative">
                <Lock className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isRTL ? 'right-3.5' : 'left-3.5'}`} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError || authNotice) clearAuthFeedback();
                  }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  className={`w-full py-3 bg-slate-950/70 border border-white/15 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-400 transition-all ${
                    isRTL ? 'pr-10 pl-11' : 'pl-10 pr-11'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className={`absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer ${
                    isRTL ? 'left-3' : 'right-3'
                  }`}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full py-3.5 px-5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-[0.99] text-slate-950 font-black rounded-xl shadow-xl shadow-emerald-950/50 flex items-center justify-center gap-2.5 transition-all cursor-pointer disabled:opacity-60 group"
            >
              {isSigningIn ? (
                <div className="w-5 h-5 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
              ) : (
                <>
                  <span className="text-sm">{t('auth.signInBtn', 'Sign In')}</span>
                  <ArrowRight className={`w-4 h-4 transition-transform ${isRTL ? 'rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1'}`} />
                </>
              )}
            </button>

            <div className="pt-2 flex items-center justify-center">
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={isSigningIn}
                className="text-[11px] text-slate-400 hover:text-emerald-300 underline underline-offset-4 cursor-pointer transition-colors"
              >
                {t('auth.googleRecovery', 'Admin First-Time Setup / Google SSO Recovery')}
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-semibold">Department Access Control</span>
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Role-Based Security
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                يتم توجيه كل مستخدم تلقائياً لوحدات قسمه (الأدمن، التخطيط والتصنيع، المبيعات، أو خدمة العملاء) مع تسجيل سجل كامل لكل تعديل على الطلبيات.
              </p>
            </div>
          </form>
        </div>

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
