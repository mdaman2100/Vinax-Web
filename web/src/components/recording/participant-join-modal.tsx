'use client';

import { useEffect, useId, useState } from 'react';
import { Mail, Trash2, User, UserPlus } from 'lucide-react';
import type { Participant } from '@/lib/types';
import { ModalDialog } from '../dialog';
import { Button } from '../ui';

interface ParticipantJoinModalProps {
  open: boolean;
  onConfirm: (participants: Participant[]) => void;
  onCancel: () => void;
}

export function ParticipantJoinModal({
  open,
  onConfirm,
  onCancel
}: ParticipantJoinModalProps) {
  const [participants, setParticipants] = useState<Participant[]>([{ name: '', email: '' }]);
  const [error, setError] = useState('');
  const formId = useId();

  useEffect(() => {
    if (!open) setError('');
  }, [open]);

  const addParticipant = () => {
    setParticipants((prev) => [...prev, { name: '', email: '' }]);
  };

  const removeParticipant = (index: number) => {
    setParticipants((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  };

  const updateParticipant = (index: number, field: keyof Participant, value: string) => {
    setParticipants((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = participants.map((p) => ({ name: p.name.trim(), email: p.email.trim() }));
    for (const p of cleaned) {
      if (!p.name || !p.email) {
        setError('Please enter both name and email for every participant, or choose Skip.');
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(p.email)) {
        setError(`Invalid email address: ${p.email}`);
        return;
      }
    }
    setError('');
    onConfirm(cleaned);
  };

  return (
    <ModalDialog open={open} onClose={onCancel} title="Join Meeting Roster">
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Enter participant names &amp; emails. Speaker labels map automatically, and individualized
          task briefs are emailed strictly to assigned owners when the meeting ends.
        </p>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
            {participants.map((p, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3"
              >
                <div className="flex-1 space-y-2">
                  <div className="relative">
                    <label htmlFor={`${formId}-name-${idx}`} className="sr-only">
                      Participant {idx + 1} name
                    </label>
                    <User
                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id={`${formId}-name-${idx}`}
                      type="text"
                      autoFocus={idx === 0}
                      placeholder={`Speaker ${idx + 1} name (e.g. Priya Sharma)`}
                      value={p.name}
                      onChange={(e) => updateParticipant(idx, 'name', e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 text-xs"
                    />
                  </div>
                  <div className="relative">
                    <label htmlFor={`${formId}-email-${idx}`} className="sr-only">
                      Participant {idx + 1} email
                    </label>
                    <Mail
                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id={`${formId}-email-${idx}`}
                      type="email"
                      placeholder="Email (e.g. priya@company.com)"
                      value={p.email}
                      onChange={(e) => updateParticipant(idx, 'email', e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-2.5 text-xs"
                    />
                  </div>
                </div>

                {participants.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove participant ${idx + 1}`}
                    onClick={() => removeParticipant(idx)}
                    className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={addParticipant}
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Another Participant
          </Button>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setError('');
                onConfirm([]);
              }}
            >
              Skip emails
            </Button>

            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Proceed to Consent
              </Button>
            </div>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
