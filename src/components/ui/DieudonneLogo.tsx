export function DieudonneLogo({
  size = 28,
  showWordmark = true,
  className = '',
}: {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="16" className="fill-[#111110] dark:fill-white" />
        <path
          d="M19 16h13.5C43 16 49 22 49 32s-6 16-16.5 16H19V16zm8.2 7.2v17.6h5.1c5.8 0 8.8-3.4 8.8-8.8s-3-8.8-8.8-8.8h-5.1z"
          className="fill-white dark:fill-[#111110]"
        />
        <path d="M31.5 26.8L39 32l-7.5 5.2V26.8z" fill="#E5484D" />
      </svg>
      {showWordmark && (
        <span className="font-display text-[17px] font-extrabold tracking-[0.06em] text-[#111110] dark:text-white whitespace-nowrap shrink-0">
          DIEUDONNE
        </span>
      )}
    </span>
  );
}
