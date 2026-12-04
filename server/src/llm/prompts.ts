import type { MeetingNotes } from './llm.js';
import type { SegmentRow, SourceMode } from '../db/types.js';
import { labelForSpeaker } from '../stt/speaker.js';
import { fmtClock } from '../utils/time.js';

export interface Participant {
  name: string;
  email: string;
}

export const NOTES_SYSTEM = `You are Vinxa, an enterprise meeting-notes assistant. You convert raw meeting transcripts into precise, factual notes. You never invent content that is not in the transcript. You reply with ONLY a single valid JSON object — no prose, no markdown fences.`;

export function buildTranscriptText(
  segments: SegmentRow[],
  names: Record<string, string>,
  sourceMode?: SourceMode
): string {
  return segments
    .map(
      (s) =>
        `[${fmtClock(s.startMs)}] ${labelForSpeaker(Number(s.speaker), names, sourceMode)}: ${s.text}`
    )
    .join('\n');
}

function notesKeySpec(participants: Participant[] = []): string {
  const rosterRules =
    participants.length > 0
      ? `
Registered Participants Roster:
${participants.map((p) => `- ${p.name} (${p.email})`).join('\n')}

Owner Matching Rules:
- Match each action item to a participant in the roster when spoken or implied (e.g. set "owner" to the participant's exact name and "owner_email" to their registered email).
- If an assignee is not in the roster, set "owner_email" to null.`
      : '';

  return `${rosterRules}
Produce a JSON object with exactly these keys:
- "title": a short meeting title (max 8 words)
- "summary": 3-6 factual sentences covering what was discussed and concluded
- "decisions": array of explicit decisions made (strings). Empty array if none.
- "action_items": array of {"task": string, "owner": person name or "Unassigned", "owner_email": registered participant email or null, "due": deadline text or null}. Only actions actually agreed in the transcript. Empty array if none.
- "topics": 3-8 short topic tags`;
}

export function notesUserPrompt(
  transcript: string,
  language: string,
  outputLanguage?: string,
  participants: Participant[] = []
): string {
  const langInstruction =
    outputLanguage && outputLanguage.trim().length > 0
      ? `Write all notes in ${outputLanguage.trim()}.`
      : `Write all notes in the primary language of the transcript (hint: ${language}).`;

  return `Below is a live meeting transcript with timestamps and speaker names.
${langInstruction}

${notesKeySpec(participants)}

TRANSCRIPT:
"""
${transcript}
"""`;
}

export const MAP_SYSTEM = `You are Vinxa, an enterprise meeting-notes assistant. You summarize PART of a long meeting transcript into structured JSON without inventing facts. Reply with ONLY a single valid JSON object.`;

export function mapUserPrompt(
  chunk: string,
  language: string,
  participants: Participant[] = []
): string {
  return `Summarize this section of a longer meeting transcript (language hint: ${language}).
${notesKeySpec(participants)}

TRANSCRIPT SECTION:
"""
${chunk}
"""`;
}

export const REDUCE_SYSTEM = `You are Vinxa, an enterprise meeting-notes assistant. Merge partial meeting notes from consecutive sections into one clean, deduplicated JSON summary. Reply with ONLY a single valid JSON object.`;

export function reduceUserPrompt(
  partials: MeetingNotes[],
  outputLanguage?: string,
  participants: Participant[] = []
): string {
  const langInstruction =
    outputLanguage && outputLanguage.trim().length > 0
      ? `Write the merged notes in ${outputLanguage.trim()}.`
      : 'Keep the same language as the partial notes.';
  return `Merge these partial meeting notes into one cohesive, deduplicated JSON object.
${langInstruction}
${notesKeySpec(participants)}

PARTIAL NOTES:
${JSON.stringify(partials, null, 2)}`;
}

export const ASK_SYSTEM = `You are Vinxa, an enterprise meeting intelligence assistant. Answer questions using ONLY the provided meeting excerpts and summaries. Cite supporting excerpts inline like [1], [2]. If the excerpts do not contain the answer, say so clearly and never guess. Reply with ONLY valid JSON: {"answer": string, "used": number[]}.`;

export function askUserPrompt(question: string, context: string): string {
  return `QUESTION: ${question}

MEETING CONTEXT:
${context}

Return JSON {"answer": string, "used": [1-based excerpt numbers you actually relied on]}.`;
}
