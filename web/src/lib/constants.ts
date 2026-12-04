export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000';

export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/+$/, '') ||
  API_URL.replace(/^http/i, 'ws');

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'multi', label: 'Hinglish / Multi-language' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' }
] as const;

export const OUTPUT_LANGUAGES = [
  { code: '', label: 'Same as transcript' },
  { code: 'English', label: 'English' },
  { code: 'Hindi', label: 'Hindi' },
  { code: 'Spanish', label: 'Spanish' },
  { code: 'French', label: 'French' },
  { code: 'German', label: 'German' }
] as const;

export const SPEAKER_PALETTE = [
  { badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800', dot: 'bg-indigo-500' },
  { badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800', dot: 'bg-emerald-500' },
  { badge: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 border-amber-200 dark:border-amber-800', dot: 'bg-amber-500' },
  { badge: 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200 border-rose-200 dark:border-rose-800', dot: 'bg-rose-500' },
  { badge: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-200 border-cyan-200 dark:border-cyan-800', dot: 'bg-cyan-500' }
];

export function speakerDisplayName(
  speakerIndex: number | string,
  names: Record<string, string>,
  sourceMode?: 'mic' | 'tab' | 'mic_tab'
): string {
  const key = String(speakerIndex);
  const custom = names[key];
  if (custom && custom.trim().length > 0) return custom.trim();
  if (sourceMode === 'mic_tab' && key === '1') return 'Speaker 1 (You)';
  return `Speaker ${key}`;
}
