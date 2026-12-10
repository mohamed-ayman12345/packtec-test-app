import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AppLanguage,
  formatLocalizedDate,
  formatLocalizedNumber,
  translateKey,
  translateStatus,
} from './translations';

const STORAGE_KEY = 'packtec_erp_language';

interface LanguageContextValue {
  language: AppLanguage;
  lang: AppLanguage;
  isRtl: boolean;
  isRTL: boolean;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  t: (key: string, fallback?: string) => string;
  translateStatus: (status?: string | null) => string;
  formatNumber: (value: number | string | null | undefined, maxDecimals?: number) => string;
  formatDate: (iso?: string | null) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    if (typeof window === 'undefined') return 'en';
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'ar' ? 'ar' : 'en';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    }
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, language);
    }
  }, [language]);

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
  };

  const toggleLanguage = () => {
    setLanguageState((prev) => (prev === 'ar' ? 'en' : 'ar'));
  };

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      lang: language,
      isRtl: language === 'ar',
      isRTL: language === 'ar',
      setLanguage,
      toggleLanguage,
      t: (key: string, fallback?: string) => translateKey(language, key, fallback),
      translateStatus: (status?: string | null) => translateStatus(language, status),
      formatNumber: (v, maxDecimals) => formatLocalizedNumber(language, v, maxDecimals),
      formatDate: (iso) => formatLocalizedDate(language, iso),
    }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      language: 'en',
      lang: 'en',
      isRtl: false,
      isRTL: false,
      setLanguage: () => {},
      toggleLanguage: () => {},
      t: (key: string, fallback?: string) => translateKey('en', key, fallback),
      translateStatus: (status?: string | null) => translateStatus('en', status),
      formatNumber: (v, maxDecimals) => formatLocalizedNumber('en', v, maxDecimals),
      formatDate: (iso) => formatLocalizedDate('en', iso),
    };
  }
  return ctx;
}
