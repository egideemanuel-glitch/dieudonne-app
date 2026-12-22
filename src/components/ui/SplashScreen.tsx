import { useEffect, useState } from 'react';
import { DieudonneLogo } from './DieudonneLogo';

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = prefersReduced ? 300 : 1050;
    const endDelay = prefersReduced ? 350 : 1380;

    const t1 = window.setTimeout(() => setFading(true), fadeDelay);
    const t2 = window.setTimeout(onDone, endDelay);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onDone]);

  return (
    <div
      role="status"
      aria-label="Loading DIEUDONNE"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0C0C0E] text-white transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center gap-5 animate-fade-in">
        <div className="absolute -inset-12 rounded-full bg-[#E5484D]/15 blur-3xl pointer-events-none" />
        <div className="relative scale-125">
          <DieudonneLogo size={56} showWordmark={false} />
        </div>
        <div className="relative text-center space-y-1.5">
          <div className="font-display text-3xl sm:text-4xl font-extrabold tracking-[0.18em] text-white">
            DIEUDONNE
          </div>
          <p className="text-xs sm:text-sm tracking-[0.22em] uppercase text-zinc-400">
            Video · Shorts · Social · Live · Chat
          </p>
        </div>
        <div className="relative mt-3 w-36 h-1 rounded-full bg-zinc-800 overflow-hidden">
          <div className="h-full w-2/3 bg-gradient-to-r from-[#E5484D] via-amber-400 to-[#E5484D] rounded-full animate-pulse" />
        </div>
      </div>
    </div>
  );
}
