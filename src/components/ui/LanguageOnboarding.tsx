import { useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { LANGUAGE_REGISTRY, type AppLanguage } from '../../types/models';
import { DieudonneLogo } from './DieudonneLogo';

interface LanguageOnboardingProps {
  onComplete: (lang: AppLanguage) => void;
}

export function LanguageOnboarding({ onComplete }: LanguageOnboardingProps) {
  const { language, setLanguage, confirmLanguageSelection, t } = useLanguage();
  const [selected, setSelected] = useState<AppLanguage>(language);

  const handlePick = (code: AppLanguage) => {
    setSelected(code);
    setLanguage(code);
  };

  const handleContinue = () => {
    confirmLanguageSelection(selected);
    onComplete(selected);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lang-onboarding-title"
      className="fixed inset-0 z-50 flex flex-col bg-[#F7F7F5] dark:bg-[#0B0B0D] text-[#111110] dark:text-[#F4F4F2] overflow-y-auto pt-safe pb-safe"
    >
      <div className="flex-1 w-full max-w-2xl mx-auto px-5 sm:px-8 py-8 sm:py-12 flex flex-col justify-between gap-8">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <DieudonneLogo size={32} />
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <Globe className="w-4 h-4 text-[#E5484D]" />
              {LANGUAGE_REGISTRY.length}
            </span>
          </div>

          <div className="space-y-2">
            <h1
              id="lang-onboarding-title"
              className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance"
            >
              {t('onboarding.title')}
            </h1>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
              {t('onboarding.subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label={t('onboarding.title')}>
            {LANGUAGE_REGISTRY.map((item) => {
              const active = selected === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handlePick(item.code)}
                  className={`min-h-[60px] px-4 py-3.5 rounded-2xl border text-start flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#111110] dark:bg-white text-white dark:text-[#111110] border-transparent shadow-sm'
                      : 'bg-white dark:bg-[#141417] border-[#E6E6E1] dark:border-zinc-800 hover:border-[#E5484D]/50 text-[#111110] dark:text-zinc-100'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-display text-base font-bold leading-tight truncate">
                      {item.nativeName}
                    </div>
                    <div
                      className={`text-xs mt-0.5 truncate ${
                        active ? 'text-white/75 dark:text-zinc-600' : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {item.name} · {item.region}
                    </div>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center border transition-colors ${
                      active
                        ? 'bg-[#E5484D] border-[#E5484D] text-white'
                        : 'border-zinc-300 dark:border-zinc-700'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={handleContinue}
            className="w-full min-h-[52px] px-6 py-3.5 rounded-2xl bg-[#E5484D] hover:bg-[#D13A3F] text-white font-display text-sm sm:text-base font-bold transition-colors cursor-pointer"
          >
            {t('onboarding.continue')}
          </button>
          <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
            {t('onboarding.changeLater')}
          </p>
        </div>
      </div>
    </div>
  );
}
