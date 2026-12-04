'use client';

import { useEffect, useId, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { ModalDialog } from '../dialog';
import { Button } from '../ui';

interface ConsentModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConsentModal({ open, onCancel, onConfirm }: ConsentModalProps) {
  const [checked, setChecked] = useState(false);
  const checkboxId = useId();

  useEffect(() => {
    if (!open) setChecked(false);
  }, [open]);

  return (
    <ModalDialog open={open} onClose={onCancel} title="Confirm participant consent">
      <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-amber-950 dark:text-amber-100">
          <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <p className="font-medium leading-relaxed">
            Everyone in this meeting must consent to being recorded and transcribed. Do you confirm?
          </p>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Vinxa Live displays a visible recording indicator while capture is active. Audio is streamed
          for live transcription and discarded immediately (only the transcript is saved). You can
          permanently delete any recording and its notes at any time.
        </p>

        <label
          htmlFor={checkboxId}
          className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
        >
          <input
            id={checkboxId}
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 accent-indigo-600"
          />
          <span className="text-slate-800 dark:text-slate-100 font-medium">
            I confirm that all participants consent to being recorded and transcribed.
          </span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={!checked}
            onClick={() => {
              if (!checked) return;
              onConfirm();
            }}
          >
            Start recording
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
