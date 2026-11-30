import React from 'react';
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
} from 'lucide-react';
import { PackTecLogo } from '../common/PackTecLogo';
import { useAuth } from '../../contexts/AuthContext';
import brandedBagsBg from '../../assets/images/packtec_branded_bags_1793254838453.jpg';

export const LoginView: React.FC = () => {
  const { signInWithGoogle, isSigningIn, authError } = useAuth();

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col lg:flex-row relative overflow-hidden selection:bg-emerald-500 selection:text-white">
      {/* FULL SCREEN BACKGROUND IMAGE: Paper Converting Lines & Luxury Bags Branded with Pack-tec Logo */}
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
      <div className="relative flex-1 min-h-[480px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-14 z-10 overflow-hidden">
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
                12 <span className="text-xs text-slate-400 font-sans">Lines</span>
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

      {/* RIGHT SIDE: Real Google Sign-In Authentication Panel */}
      <div className="w-full lg:w-[490px] xl:w-[540px] bg-[#0A1120]/75 lg:bg-[#0A1120]/80 backdrop-blur-sm border-t lg:border-t-0 lg:border-l border-white/15 p-6 sm:p-10 lg:p-12 flex flex-col justify-between relative z-20 shadow-2xl shadow-black/70">
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600 shadow-sm shadow-emerald-500/50" />

        <div className="my-auto">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-xs shadow-emerald-400/80 animate-pulse" />
              <span className="text-xs font-mono font-bold tracking-wider text-slate-300 uppercase">
                LIVE PRODUCTION AUTH
              </span>
            </div>
            <span className="text-[11px] font-mono text-emerald-300 bg-emerald-950/70 border border-emerald-500/40 px-2.5 py-0.5 rounded-full font-semibold">
              Pack-tec ERP
            </span>
          </div>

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
          <p className="text-xs sm:text-sm text-slate-300 mt-2 text-center font-normal leading-relaxed">
            سجّل الدخول بحساب Google المعتمد للوصول إلى قاعدة البيانات الحية وإدارة الطلبيات وخطوط الإنتاج.
          </p>

          <div className="mt-8 space-y-5">
            {authError && (
              <div className="p-3.5 bg-red-950/80 border border-red-500/50 rounded-xl text-xs text-red-200 flex items-center gap-2.5 font-medium backdrop-blur-xs">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={isSigningIn}
              className="w-full py-4 px-5 bg-white hover:bg-slate-100 active:scale-[0.99] text-slate-900 font-extrabold rounded-xl shadow-xl shadow-black/40 flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-70 group"
            >
              {isSigningIn ? (
                <div className="w-5 h-5 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin" />
              ) : (
                <>
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span className="text-sm">Continue with Google</span>
                  <ArrowRight className="w-4 h-4 text-slate-600 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>

            <div className="p-4 rounded-xl bg-slate-950/60 border border-white/10 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-semibold">Verified Session Control</span>
                <span className="text-emerald-400 font-bold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  SSL &amp; OAuth 2.0
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                يتم ربط الصلاحيات تلقائياً بناءً على البريد الإلكتروني الموثق. جميع العمليات والطلبيات محفوظة مباشرة في قاعدة البيانات الحية.
              </p>
            </div>
          </div>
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
