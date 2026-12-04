import { sha256Hex } from '../utils/crypto.js';

/** Seeded demo meetings use this owner hash so they are visible in every browser (demo data only). */
export const SEED_OWNER_HASH = sha256Hex('vinxa-seed-demo-owner');

export type SourceMode = 'mic' | 'tab' | 'mic_tab';
export type MeetingStatus = 'recording' | 'processing' | 'ready' | 'failed';

export interface MeetingRow {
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
  ownerTokenHash: string;
  llmError: string | null;
}

export interface SegmentRow {
  id: number;
  meetingId: string;
  speaker: string; // "1", "2", ...
  text: string;
  startMs: number;
  endMs: number;
}

export interface ActionItemRow {
  id: number;
  meetingId: string;
  task: string;
  owner: string;
  due: string | null;
  done: boolean;
}

export interface HighlightRow {
  id: number;
  meetingId: string;
  atMs: number;
  note: string;
  createdAt: string;
}

export interface MeetingFull {
  meeting: MeetingRow;
  segments: SegmentRow[];
  actionItems: ActionItemRow[];
  highlights: HighlightRow[];
}

export interface SearchMatch {
  meetingId: string;
  kind: 'transcript' | 'summary' | 'title' | 'action';
  segmentId: number | null;
  atMs: number | null;
  snippet: string;
}

export interface SearchResult {
  meetings: MeetingRow[];
  matches: SearchMatch[];
}

export interface AskCitation {
  meetingId: string;
  title: string;
  atMs: number;
  segmentId: number;
  snippet: string;
}

export interface CreateMeetingInput {
  title?: string;
  sourceMode: SourceMode;
  language: string;
  ownerTokenHash: string;
}

export interface MeetingPatch {
  title?: string;
  status?: MeetingStatus;
  summary?: string;
  decisions?: string[];
  topics?: string[];
  speakerNames?: Record<string, string>;
  shareSlug?: string | null;
  endedAt?: string | null;
  durationMs?: number;
  llmError?: string | null;
}

export interface ActionItemPatch {
  task?: string;
  owner?: string;
  due?: string | null;
  done?: boolean;
}

export interface NewSegment {
  speaker: string;
  text: string;
  startMs: number;
  endMs: number;
}

export interface NewActionItem {
  task: string;
  owner: string;
  due: string | null;
}

/** Single storage interface hiding Postgres/SQLite behind one contract. */
export interface Repository {
  ping(): Promise<boolean>;
  createMeeting(input: CreateMeetingInput): Promise<MeetingRow>;
  getMeeting(id: string): Promise<MeetingRow | null>;
  getMeetingBySlug(slug: string): Promise<MeetingRow | null>;
  getMeetingFull(id: string): Promise<MeetingFull | null>;
  listMeetings(ownerHash: string, limit?: number): Promise<MeetingRow[]>;
  updateMeeting(id: string, patch: MeetingPatch): Promise<MeetingRow | null>;
  deleteMeeting(id: string): Promise<void>;

  replaceSegments(meetingId: string, segments: NewSegment[]): Promise<void>;
  getSegments(meetingId: string): Promise<SegmentRow[]>;

  createActionItems(meetingId: string, items: NewActionItem[]): Promise<void>;
  deleteActionItemsForMeeting(meetingId: string): Promise<void>;
  getActionItems(meetingId: string): Promise<ActionItemRow[]>;
  updateActionItem(id: number, patch: ActionItemPatch): Promise<ActionItemRow | null>;
  getActionItemOwnerHash(id: number): Promise<string | null>;

  addHighlight(meetingId: string, atMs: number, note: string): Promise<HighlightRow>;
  getHighlights(meetingId: string): Promise<HighlightRow[]>;

  setShareSlug(id: string, slug: string | null): Promise<void>;
  search(ownerHash: string, q: string, limit?: number): Promise<SearchResult>;
  topSegmentsForAsk(
    ownerHash: string,
    q: string,
    limit?: number
  ): Promise<Array<SegmentRow & { meetingTitle: string }>>;
  topSummariesForAsk(
    ownerHash: string,
    q: string,
    limit?: number
  ): Promise<Array<{ id: string; title: string; summary: string }>>;
}

/** Strip owner secrets before sending a meeting to any client. */
export function toPublicMeeting(m: MeetingRow): Omit<MeetingRow, 'ownerTokenHash'> {
  const { ownerTokenHash: _ignored, ...rest } = m;
  return rest;
}

export function toPublicFull(f: MeetingFull): {
  meeting: Omit<MeetingRow, 'ownerTokenHash'>;
  segments: SegmentRow[];
  actionItems: ActionItemRow[];
  highlights: HighlightRow[];
} {
  return {
    meeting: toPublicMeeting(f.meeting),
    segments: f.segments,
    actionItems: f.actionItems,
    highlights: f.highlights
  };
}
