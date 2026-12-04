'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ur } from './ur';
export type Locale = 'en' | 'ur';
export function translate<T>(value: T, locale: Locale): T {
  if (locale !== 'ur' || typeof value !== 'string') return value;
  const key = value.replace(/\s+/g, ' ').trim();
  const translated = ur[key];
  if (!translated) {
    const restored = /^Restored (\d+) encrypted conversation\(s\); (\d+) already present\. Current conversation kept\.$/.exec(key);
    if (restored) return `خفیہ گفتگو بحال: ${restored[1]}؛ پہلے سے موجود: ${restored[2]}۔ موجودہ گفتگو برقرار ہے۔` as T;
    const imported = /^Import committed: (\d+) added; (\d+) already present\. Open History to continue restored conversations\.$/.exec(key);
    if (imported) return `درآمد محفوظ ہو گئی؛ ${imported[1]} شامل، ${imported[2]} پہلے سے موجود۔ بحال گفتگو جاری رکھنے کے لیے تاریخ کھولیں۔` as T;
  }
  return (translated ? value.replace(key, translated) : value) as T;
}
const defaultValue = { locale: 'en' as Locale, setLocale: (_locale: Locale) => {}, t: <T,>(value: T): T => value };
const LocaleContext = createContext(defaultValue);
export function I18nProvider({ locale, setLocale = defaultValue.setLocale, children }: { locale: Locale; setLocale?: (locale: Locale) => void; children: ReactNode }) {
  const value = useMemo(() => ({ locale, setLocale, t: <T,>(text: T) => translate(text, locale) }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
export const useI18n = () => useContext(LocaleContext);
export function LocaleSwitch() {
  const { locale, setLocale } = useI18n();
  return <div className="my-3 flex gap-3" aria-label="Interface language"><button type="button" className="underline" lang="en" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>English</button><button type="button" className="underline" lang="ur" aria-pressed={locale === 'ur'} onClick={() => setLocale('ur')}>اردو</button></div>;
}
export function BrowserLocale({ preferred, children }: { preferred?: Locale; children: ReactNode }) {
  const [locale, setLanguage] = useState<Locale>('en');
  useEffect(() => { try { setLanguage(preferred ?? (localStorage.getItem('koi_ui_locale') === 'ur' ? 'ur' : 'en')); } catch { setLanguage(preferred ?? 'en'); } }, [preferred]);
  useEffect(() => {
    const html = document.documentElement, previous = { lang: html.lang, dir: html.dir };
    html.lang = locale; html.dir = locale === 'ur' ? 'rtl' : 'ltr';
    return () => { html.lang = previous.lang; html.dir = previous.dir; };
  }, [locale]);
  const setLocale = (next: Locale) => { setLanguage(next); try { localStorage.setItem('koi_ui_locale', next); } catch { /* Session locale still works. */ } };
  return <I18nProvider locale={locale} setLocale={setLocale}>{children}</I18nProvider>;
}
