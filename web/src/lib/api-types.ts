import type {
  ActionItem,
  AskCitation,
  HealthStatus,
  Highlight,
  Meeting,
  MeetingFull,
  SearchMatch,
  SourceMode
} from './types';

export interface CreateMeetingPayload {
  title?: string;
  language: string;
  sourceMode: SourceMode;
  ownerToken: string;
}

export interface ListMeetingsResponse {
  meetings: Meeting[];
  matches: SearchMatch[];
}

export interface UpdateMeetingPayload {
  title?: string;
  summary?: string;
  decisions?: string[];
  topics?: string[];
  speakerNames?: Record<string, string>;
}

export interface ShareResponse {
  slug: string;
  url: string;
}

export interface AskResponse {
  answer: string;
  citations: AskCitation[];
}

export interface WebhookResponse {
  delivered: boolean;
  status: number;
  error?: string;
}

export type { ActionItem, HealthStatus, Highlight, Meeting, MeetingFull };
