import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type FontScale = 'normal' | 'large' | 'xl';

export interface AccessibilitySettings {
  fontScale: FontScale;
  reducedMotion: boolean;
  highContrast: boolean;
}

const DEFAULT_SETTINGS: AccessibilitySettings = {
  fontScale: 'normal',
  reducedMotion: false,
  highContrast: false,
};

interface AccessibilityContextValue {
  settings: AccessibilitySettings;
  setFontScale: (scale: FontScale) => void;
  setReducedMotion: (val: boolean) => void;
  setHighContrast: (val: boolean) => void;
  reset: () => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AccessibilitySettings>(() => {
    try {
      const raw = window.localStorage.getItem('dieudonne-a11y');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AccessibilitySettings>;
        return {
          fontScale:
            parsed.fontScale === 'large' || parsed.fontScale === 'xl' ? parsed.fontScale : 'normal',
          reducedMotion: Boolean(parsed.reducedMotion),
          highContrast: Boolean(parsed.highContrast),
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.fontScale = settings.fontScale;
    root.classList.toggle('a11y-reduce-motion', settings.reducedMotion);
    root.classList.toggle('a11y-high-contrast', settings.highContrast);
    try {
      window.localStorage.setItem('dieudonne-a11y', JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  return (
    <AccessibilityContext.Provider
      value={{
        settings,
        setFontScale: (fontScale) => setSettings((s) => ({ ...s, fontScale })),
        setReducedMotion: (reducedMotion) => setSettings((s) => ({ ...s, reducedMotion })),
        setHighContrast: (highContrast) => setSettings((s) => ({ ...s, highContrast })),
        reset: () => setSettings(DEFAULT_SETTINGS),
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) throw new Error('useAccessibility must be used within AccessibilityProvider');
  return ctx;
}
