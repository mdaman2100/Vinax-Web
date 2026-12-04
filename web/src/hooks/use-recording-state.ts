import { createContext, useContext } from 'react';
import type { ConnectionStatus, Highlight, LiveLine, Participant, SourceMode } from '@/lib/types';

export interface StartRecordingConfig {
  title?: string;
  mode: SourceMode;
  language: string;
  outputLanguage?: string;
  participants?: Participant[];
}

export interface RecordingContextValue {
  isRecording: boolean;
  isPaused: boolean;
  isStopping: boolean;
  meetingId: string | null;
  sourceMode: SourceMode;
  language: string;
  outputLanguage: string;
  elapsedMs: number;
  audioLevel: number;
  connectionStatus: ConnectionStatus;
  latencyMs: number | null;
  lines: LiveLine[];
  interim: LiveLine | null;
  speakerNames: Record<string, string>;
  participants: Participant[];
  highlights: Highlight[];
  setOutputLanguage: (lang: string) => void;
  startRecording: (cfg: StartRecordingConfig) => Promise<void>;
  pauseRecording: () => void;
  resumeRecording: () => void;
  stopRecording: () => Promise<void>;
  addHighlight: (note?: string) => void;
  renameSpeaker: (speakerIndex: number, name: string) => void;
}

export const RecordingContext = createContext<RecordingContextValue | null>(null);

export function useRecordingState(): RecordingContextValue {
  const ctx = useContext(RecordingContext);
  if (!ctx) {
    throw new Error('useRecordingState must be used inside <RecordingProvider>');
  }
  return ctx;
}
