export interface SttEvent {
  kind: 'interim' | 'final';
  /** 1-based speaker index: 1 = Speaker 1 (mic / "You"), 2 = Speaker 2 (tab or diarized) */
  speaker: number;
  text: string;
  startMs: number;
  endMs: number;
  /** 1-based channel: 1 = mic, 2 = tab */
  channel: number;
}

export interface SttSessionOptions {
  language: string;
  channels: 1 | 2;
  /** Added to all emitted times — used after client reconnects mid-meeting. */
  offsetMs: number;
  onEvent: (ev: SttEvent) => void;
  onError: (message: string) => void;
  onNotice?: (message: string) => void;
  onFatal?: (reason: string) => void;
}

export interface SttSession {
  sendAudio(pcm: Buffer): void;
  pause(): void;
  resume(): void;
  /**
   * Flush pending utterances, close the upstream stream, and resolve with every
   * final event produced during teardown.
   */
  finish(): Promise<SttEvent[]>;
}
