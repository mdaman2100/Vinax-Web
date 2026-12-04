'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { RecordingContext } from '@/hooks/use-recording-state';
import { useRecorder } from '@/hooks/use-recorder';
import { api } from '@/lib/api';
import { getAutoWebhookEnabled, getSavedWebhookUrl } from '@/lib/owner-token';
import { fmtClock } from '@/lib/time';
import { useToast } from '../toast';

const DEFAULT_TITLE = 'Vinxa Live — AI Meeting Notetaker';

export function RecordingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { pushToast } = useToast();

  const recorder = useRecorder({
    onNavigateToNotes: (id) => {
      if (getAutoWebhookEnabled()) {
        const url = getSavedWebhookUrl();
        if (url) {
          void api
            .sendWebhook(id, url)
            .then((res) => {
              if (res.delivered) {
                pushToast('Action items auto-sent to webhook.', 'success');
              }
            })
            .catch(() => {});
        }
      }
      router.push(`/notes/${id}`);
    },
    onToast: (msg, variant) => {
      pushToast(msg, variant);
    }
  });

  useEffect(() => {
    if (recorder.isRecording) {
      document.title = `🔴 Recording ${fmtClock(recorder.elapsedMs)} — Vinxa Live`;
    } else if (recorder.isStopping) {
      document.title = '⏳ Generating notes… — Vinxa Live';
    } else {
      document.title = DEFAULT_TITLE;
    }
  }, [recorder.elapsedMs, recorder.isRecording, recorder.isStopping]);

  useEffect(() => {
    if (!recorder.isRecording && !recorder.isStopping) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [recorder.isRecording, recorder.isStopping]);

  return (
    <RecordingContext.Provider value={recorder}>{children}</RecordingContext.Provider>
  );
}
