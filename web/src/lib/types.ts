export type SourceMode = 'mic' | 'tab' | 'mic_tab';
export type MeetingStatus = 'recording' | 'processing' | 'ready' | 'failed';
export type ConnectionStatus = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'paused' | 'stopping';

export interface Participant {
  name: string;
  email: string;
}

export interface Meeting {
  id: string;
  title: string;
  createdAt: string;
  endedAt: string | null;
  durationMs: number;
  status: MeetingStatus;
  summary: string | null;
  decisions: string[];
  topics: string[];
  shareSlug: string | null;
  sourceMode: SourceMode;
  language: string;
  speakerNames: Record<string, string>;
  llmError: string | null;
}

export interface Segment {
  id: number;
  meetingId: string;
  speaker: string;
  text: string;
  startMs: number;
  endMs: number;
}

export interface LiveLine {
  key: string;
  speaker: number;
  text: string;
  startMs: number;
  endMs: number;
  channel: number;
  isFinal: boolean;
}

export interface ActionItem {
  id: number;
  meetingId: string;
  task: string;
  owner: string;
  due: string | null;
  done: boolean;
}

export interface Highlight {
  id: number;
  meetingId: string;
  atMs: number;
  note: string;
  createdAt: string;
}

export interface MeetingFull {
  meeting: Meeting;
  segments: Segment[];
  actionItems: ActionItem[];
  highlights: Highlight[];
}

export interface SearchMatch {
  meetingId: string;
  kind: 'transcript' | 'summary' | 'title' | 'action';
  segmentId: number | null;
  atMs: number | null;
  snippet: string;
}

export interface AskCitation {
  meetingId: string;
  title: string;
  atMs: number;
  segmentId: number;
  snippet: string;
}

export interface HealthStatus {
  ok: boolean;
  db: 'up' | 'down';
  dbDriver: string;
  stt: string;
  llm: string;
  demoMode: boolean;
}
