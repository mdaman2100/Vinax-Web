import { toPublicFull, type MeetingPatch, type Repository, type SegmentRow, type SourceMode } from '../db/types.js';
import { useMockLlm } from '../env.js';
import { loadSample, loadSampleNotes } from '../stt/mock.js';
import { labelForSpeaker } from '../stt/speaker.js';
import { sendIndividualTaskEmail } from '../utils/email.js';
import { LlmError, llmJson, notesSchema, type MeetingNotes } from './llm.js';
import {
  MAP_SYSTEM,
  NOTES_SYSTEM,
  REDUCE_SYSTEM,
  buildTranscriptText,
  mapUserPrompt,
  notesUserPrompt,
  reduceUserPrompt,
  type Participant
} from './prompts.js';

const CHAR_BUDGET = 48_000; // ~12k tokens

export type EmitFn = (event: Record<string, unknown>) => void;

function parseNotes(value: unknown): MeetingNotes {
  const parsed = notesSchema.safeParse(value);
  if (!parsed.success) {
    throw new LlmError(
      `LLM JSON failed schema validation: ${parsed.error.issues[0]?.message ?? 'invalid shape'}`
    );
  }
  return parsed.data;
}

function matchParticipantEmail(ownerName: string, participants: Participant[]): string | null {
  if (participants.length === 0) return null;
  const clean = ownerName.trim().toLowerCase();
  if (!clean || clean === 'unassigned') return null;

  const exact = participants.find((p) => p.name.trim().toLowerCase() === clean);
  if (exact) return exact.email;

  const partial = participants.find((p) => {
    const pLow = p.name.trim().toLowerCase();
    return pLow.includes(clean) || clean.includes(pLow.split(/\s+/)[0] ?? '');
  });
  return partial ? partial.email : null;
}

function chunkTranscript(
  segments: SegmentRow[],
  names: Record<string, string>,
  sourceMode: SourceMode
): string[] {
  const lines = buildTranscriptText(segments, names, sourceMode).split('\n');
  const budget = Math.floor(CHAR_BUDGET / 2);
  const chunks: string[] = [];
  let cur: string[] = [];
  let len = 0;

  for (const line of lines) {
    if (len + line.length > budget && cur.length > 0) {
      chunks.push(cur.join('\n'));
      cur = [];
      len = 0;
    }
    cur.push(line);
    len += line.length + 1;
  }
  if (cur.length > 0) chunks.push(cur.join('\n'));
  return chunks;
}

/**
 * Automatic fallback notes when the LLM provider fails (e.g. quota exhausted,
 * invalid key, or offline). Uses the matching sample notes if mock STT ran, or
 * builds clean extractive notes directly from the captured transcript lines.
 */
export function buildFallbackNotes(
  existingTitle: string,
  segments: SegmentRow[],
  names: Record<string, string>,
  sourceMode: SourceMode,
  participants: Participant[] = []
): MeetingNotes {
  const sample = loadSample();
  if (segments.length > 0 && segments[0].text === sample.lines[0]?.text) {
    const parsed = notesSchema.parse(loadSampleNotes());
    if (participants.length > 0) {
      parsed.action_items = parsed.action_items.map((a, idx) => {
        const matched = matchParticipantEmail(a.owner, participants);
        const mapped = participants[idx % participants.length];
        return {
          ...a,
          owner: matched ? a.owner : mapped?.name ?? a.owner,
          owner_email: matched ?? mapped?.email ?? null
        };
      });
    }
    return parsed;
  }

  const speakers = Array.from(
    new Set(segments.map((s) => labelForSpeaker(Number(s.speaker) || 1, names, sourceMode)))
  );

  const decisions: string[] = [];
  const actionItems: MeetingNotes['action_items'] = [];

  for (const seg of segments) {
    const t = seg.text.trim();
    const lower = t.toLowerCase();
    const who = labelForSpeaker(Number(seg.speaker) || 1, names, sourceMode);
    if (
      decisions.length < 5 &&
      /\b(decide|decided|agreed|agree|let's|commit|finalize|finalized)\b/i.test(lower)
    ) {
      decisions.push(t.slice(0, 200));
    }
    if (
      actionItems.length < 5 &&
      /\b(i will|i'll|we need to|can you|action item|send|draft|prepare|schedule|share)\b/i.test(
        lower
      )
    ) {
      actionItems.push({
        task: t.slice(0, 200),
        owner: who,
        owner_email: matchParticipantEmail(who, participants),
        due: null
      });
    }
  }

  const sampleSnippets = segments
    .slice(0, 3)
    .map((s) => `${labelForSpeaker(Number(s.speaker) || 1, names, sourceMode)}: "${s.text}"`)
    .join(' ');

  const summary =
    `Captured ${segments.length} transcript segment${segments.length === 1 ? '' : 's'} with ${
      speakers.join(', ') || 'participants'
    }. ${sampleSnippets}`.slice(0, 1200);

  return notesSchema.parse({
    title:
      existingTitle && existingTitle !== 'Untitled meeting'
        ? existingTitle
        : `Meeting with ${speakers.slice(0, 2).join(' & ') || 'Team'}`,
    summary,
    decisions,
    action_items: actionItems,
    topics: ['meeting', sourceMode === 'mic_tab' ? 'call' : 'voice']
  });
}

async function summarizeTranscript(
  segments: SegmentRow[],
  names: Record<string, string>,
  sourceMode: SourceMode,
  language: string,
  outputLanguage?: string,
  participants: Participant[] = []
): Promise<MeetingNotes> {
  const transcript = buildTranscriptText(segments, names, sourceMode);
  if (transcript.length <= CHAR_BUDGET) {
    return llmJson(
      NOTES_SYSTEM,
      notesUserPrompt(transcript, language, outputLanguage, participants),
      parseNotes
    );
  }

  const chunks = chunkTranscript(segments, names, sourceMode);
  const partials: MeetingNotes[] = [];
  for (const chunk of chunks) {
    partials.push(
      await llmJson(MAP_SYSTEM, mapUserPrompt(chunk, language, participants), parseNotes)
    );
  }
  return llmJson(
    REDUCE_SYSTEM,
    reduceUserPrompt(partials, outputLanguage, participants),
    parseNotes
  );
}

export async function generateAndSaveNotes(
  repo: Repository,
  meetingId: string,
  outputLanguage: string | undefined,
  emit: EmitFn,
  participants: Participant[] = []
): Promise<void> {
  try {
    await repo.updateMeeting(meetingId, { status: 'processing', llmError: null });
    emit({ type: 'summary_started' });

    const meeting = await repo.getMeeting(meetingId);
    if (!meeting) throw new Error('Meeting not found');

    const segments = await repo.getSegments(meetingId);
    let notes: MeetingNotes;

    if (segments.length === 0) {
      notes = notesSchema.parse({
        title: meeting.title === 'Untitled meeting' ? 'Empty recording' : meeting.title,
        summary: 'No speech was captured in this meeting, so there is nothing to summarize.',
        decisions: [],
        action_items: [],
        topics: []
      });
    } else if (useMockLlm()) {
      notes = buildFallbackNotes(
        meeting.title,
        segments,
        meeting.speakerNames,
        meeting.sourceMode,
        participants
      );
    } else {
      try {
        notes = await summarizeTranscript(
          segments,
          meeting.speakerNames,
          meeting.sourceMode,
          meeting.language,
          outputLanguage,
          participants
        );
      } catch (llmErr) {
        const reason = llmErr instanceof Error ? llmErr.message : 'LLM error';
        console.warn(`[llm] ${reason} — shifting automatically to fallback notes`);
        emit({
          type: 'notice',
          message: 'LLM API failed — shifted automatically to fallback notes.'
        });
        notes = buildFallbackNotes(
          meeting.title,
          segments,
          meeting.speakerNames,
          meeting.sourceMode,
          participants
        );
      }
    }

    const patch: MeetingPatch = {
      status: 'ready',
      summary: notes.summary,
      decisions: notes.decisions,
      topics: notes.topics,
      llmError: null
    };
    if (meeting.title === 'Untitled meeting' || !meeting.title) {
      patch.title = notes.title;
    }

    await repo.updateMeeting(meetingId, patch);
    await repo.deleteActionItemsForMeeting(meetingId);
    if (notes.action_items.length > 0) {
      await repo.createActionItems(
        meetingId,
        notes.action_items.map((a) => ({
          task: a.task,
          owner: a.owner || 'Unassigned',
          due: a.due ?? null
        }))
      );
    }

    // Dispatch individualized task emails strictly to registered assignees
    if (participants.length > 0 && notes.action_items.length > 0) {
      const dateStr = new Date(meeting.createdAt).toLocaleDateString();
      const summarySnippet =
        notes.summary.length > 300 ? `${notes.summary.slice(0, 300)}...` : notes.summary;
      const finalTitle = patch.title ?? meeting.title;
      let dispatched = 0;
      let lastMode: 'smtp' | 'mock' = 'mock';

      for (const item of notes.action_items) {
        const targetEmail = item.owner_email ?? matchParticipantEmail(item.owner, participants);
        if (!targetEmail) continue;
        const result = await sendIndividualTaskEmail({
          toEmail: targetEmail,
          recipientName: item.owner,
          meetingTitle: finalTitle,
          meetingDate: dateStr,
          summarySnippet,
          task: { task: item.task, due: item.due }
        });
        if (result.ok) {
          dispatched += 1;
          lastMode = result.mode;
        }
      }

      if (dispatched > 0) {
        emit({
          type: 'notice',
          message: `Dispatched ${dispatched} individualized task email${dispatched === 1 ? '' : 's'} (${lastMode === 'smtp' ? 'SMTP' : 'console mock'}).`
        });
      }
    }

    const full = await repo.getMeetingFull(meetingId);
    emit({
      type: 'summary_done',
      meeting: full ? toPublicFull(full).meeting : null
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown LLM failure';
    await repo
      .updateMeeting(meetingId, { status: 'failed', llmError: message.slice(0, 500) })
      .catch(() => {});
    emit({ type: 'summary_failed', message });
  }
}
