'use client';

import { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import { SPEAKER_PALETTE, speakerDisplayName } from '@/lib/constants';
import type { SourceMode } from '@/lib/types';

interface SpeakerNamesEditorProps {
  speakerIndices: number[];
  speakerNames: Record<string, string>;
  sourceMode: SourceMode;
  onRename: (speakerIndex: number, name: string) => void;
}

export function SpeakerNamesEditor({
  speakerIndices,
  speakerNames,
  sourceMode,
  onRename
}: SpeakerNamesEditorProps) {
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');

  const list = speakerIndices.length > 0 ? speakerIndices : [1, 2];

  const startEdit = (idx: number) => {
    setEditing(idx);
    setDraft(speakerNames[String(idx)] ?? '');
  };

  const commit = (idx: number) => {
    onRename(idx, draft);
    setEditing(null);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
        Speakers (click to rename):
      </span>
      {list.map((idx) => {
        const palette = SPEAKER_PALETTE[(Math.max(1, idx) - 1) % SPEAKER_PALETTE.length];
        const label = speakerDisplayName(idx, speakerNames, sourceMode);
        if (editing === idx) {
          return (
            <form
              key={idx}
              onSubmit={(e) => {
                e.preventDefault();
                commit(idx);
              }}
              className="inline-flex items-center gap-1"
            >
              <label htmlFor={`spk-rename-${idx}`} className="sr-only">
                Rename speaker {idx}
              </label>
              <input
                id={`spk-rename-${idx}`}
                type="text"
                autoFocus
                value={draft}
                placeholder={`Speaker ${idx}`}
                maxLength={40}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setEditing(null);
                    return;
                  }
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    commit(idx);
                  }
                }}
                className="h-7 w-32 rounded-md border border-indigo-400 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                aria-label={`Save name for speaker ${idx}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          );
        }

        return (
          <button
            key={idx}
            type="button"
            onClick={() => startEdit(idx)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium hover:opacity-90 ${palette.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${palette.dot}`} aria-hidden="true" />
            <span>{label}</span>
            <Pencil className="h-3 w-3 opacity-60" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
