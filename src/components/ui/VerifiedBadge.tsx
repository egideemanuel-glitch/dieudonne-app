import { BadgeCheck } from 'lucide-react';

export function VerifiedBadge({
  verified,
  size = 'sm',
}: {
  verified?: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  if (!verified) return null;
  const cls =
    size === 'xs'
      ? 'w-3.5 h-3.5'
      : size === 'md'
        ? 'w-[18px] h-[18px]'
        : 'w-4 h-4';
  return (
    <BadgeCheck
      className={`${cls} text-[#E5484D] shrink-0 inline-block`}
      aria-label="Verified Creator"
    />
  );
}
