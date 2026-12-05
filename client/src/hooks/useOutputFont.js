import { useEffect, useState } from 'react';

const STORAGE_KEY = 'padhai_output_typography';

export function useOutputFont() {
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          family: parsed.family === 'sans' ? 'sans' : 'serif',
          size: parsed.size === 'lg' ? 'lg' : 'base',
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { family: 'serif', size: 'base' };
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }, [prefs]);

  const toggleFamily = () =>
    setPrefs((p) => ({ ...p, family: p.family === 'serif' ? 'sans' : 'serif' }));

  const toggleSize = () =>
    setPrefs((p) => ({ ...p, size: p.size === 'base' ? 'lg' : 'base' }));

  const proseClass =
    prefs.family === 'serif'
      ? prefs.size === 'lg'
        ? 'font-serif text-[16.5px] leading-[1.78]'
        : 'font-serif text-[15px] leading-[1.72]'
      : prefs.size === 'lg'
        ? 'font-sans text-[15px] leading-[1.72]'
        : 'font-sans text-[14px] leading-[1.65]';

  return {
    family: prefs.family,
    size: prefs.size,
    proseClass,
    toggleFamily,
    toggleSize,
  };
}
