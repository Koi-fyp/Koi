'use client';
import { useEffect, useState } from 'react';
import { urActivities } from './urActivities';

export function useActivityLocale() {
  const [urdu, setUrdu] = useState(false);
  useEffect(() => {
    const read = () => setUrdu(document.documentElement.lang.startsWith('ur') || localStorage.getItem('koi_ui_locale') === 'ur');
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    window.addEventListener('storage', read);
    return () => { observer.disconnect(); window.removeEventListener('storage', read); };
  }, []);
  return { t: (label: string) => urdu ? urActivities[label] ?? label : label };
}
