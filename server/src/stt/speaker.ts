/** Pure speaker helpers — shared by Deepgram parsing, prompts, and tests. */

export interface PendingUtterance {
  text: string;
  startMs: number;
  endMs: number;
}

/** "1" -> custom name if set, else "Speaker 1" (or "Speaker 1 (You)" in mic_tab mode). */
export function labelForSpeaker(
  speakerIndex: number,
  names: Record<string, string>,
  sourceMode?: 'mic' | 'tab' | 'mic_tab'
): string {
  const custom = names[String(speakerIndex)];
  if (custom && custom.trim().length > 0) return custom.trim();
  if (sourceMode === 'mic_tab' && speakerIndex === 1) return 'Speaker 1 (You)';
  return `Speaker ${speakerIndex}`;
}

/** Append a finalized chunk to the current utterance, widening the time window. */
export function mergeUtterance(
  pending: PendingUtterance | null,
  text: string,
  startMs: number,
  endMs: number
): PendingUtterance {
  return {
    text: pending ? `${pending.text} ${text}`.trim() : text,
    startMs: pending ? Math.min(pending.startMs, startMs) : startMs,
    endMs: pending ? Math.max(pending.endMs, endMs) : endMs
  };
}
