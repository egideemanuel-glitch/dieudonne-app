import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { initialsFor } from '../../utils/format';

export function Avatar({
  src,
  name,
  size = 'md',
  className = '',
}: {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const sizeMap = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-xs',
    lg: 'w-14 h-14 text-base',
    xl: 'w-24 h-24 text-2xl',
  };

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeMap[size]} rounded-full object-cover shrink-0 bg-zinc-200 dark:bg-zinc-800 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeMap[size]} rounded-full shrink-0 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-display font-bold flex items-center justify-center select-none ${className}`}
    >
      {initialsFor(name)}
    </div>
  );
}

export function MediaImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`object-cover bg-zinc-200 dark:bg-zinc-800 ${className}`}
      />
    );
  }

  return (
    <div
      className={`bg-gradient-to-br from-zinc-200 via-zinc-100 to-zinc-300 dark:from-zinc-900 dark:via-zinc-800 dark:to-zinc-900 flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400 p-4 text-center ${className}`}
    >
      <ImageOff className="w-6 h-6 opacity-60" />
      {fallbackTitle && (
        <span className="text-xs font-medium line-clamp-2 max-w-[200px] opacity-80">
          {fallbackTitle}
        </span>
      )}
    </div>
  );
}
