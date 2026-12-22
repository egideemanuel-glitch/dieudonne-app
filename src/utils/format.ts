import type { Timestamp } from 'firebase/firestore';

export function formatCount(value: number): string {
  const n = Math.max(0, Math.floor(value || 0));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n % 1_000 === 0 ? 0 : 1)}K`;
  return String(n);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (x: number) => String(x).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
}

export function formatRelativeTime(timestamp?: Timestamp | null): string {
  if (!timestamp) return 'Just now';
  const date = typeof timestamp.toDate === 'function' ? timestamp.toDate() : new Date();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatTimeShort(timestamp?: Timestamp | null): string {
  if (!timestamp) return '';
  const date = typeof timestamp.toDate === 'function' ? timestamp.toDate() : new Date();
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function slugifyHandle(input: string, fallback = 'creator'): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9_.]+/g, '')
    .slice(0, 26);
  return cleaned.length >= 2 ? cleaned : `${fallback}_${Math.floor(Math.random() * 900 + 100)}`;
}

export function initialsFor(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function truncate(str: string, max: number): string {
  const trimmed = (str || '').trim();
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max);
}

export function isPlayableVideoUrl(url?: string): boolean {
  if (!url) return false;
  return /^https?:\/\/.+\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(url) || url.includes('firebasestorage.googleapis.com');
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
