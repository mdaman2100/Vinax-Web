import 'dotenv/config';
import { getRepo } from '../src/db/index.js';
import {
  SEED_OWNER_HASH,
  type NewActionItem,
  type NewSegment,
  type SourceMode
} from '../src/db/types.js';
import { loadSample } from '../src/stt/mock.js';

interface SeedSpec {
  title: string;
  sourceMode: SourceMode;
  language: string;
  speakerNames: Record<string, string>;
  summary: string;
  decisions: string[];
  topics: string[];
  shareSlug: string | null;
  lines: Array<{ speaker: number; text: string }>;
  actions: NewActionItem[];
  highlights: Array<{ lineIdx: number; note: string }>;
}

function linesToSegments(lines: Array<{ speaker: number; text: string }>): {
  segments: NewSegment[];
  durationMs: number;
} {
  let t = 0;
  const segments: NewSegment[] = [];
  for (const line of lines) {
    const dur = Math.max(1400, line.text.split(/\s+/).length * 340);
    segments.push({
      speaker: String(line.speaker),
      text: line.text,
      startMs: t,
      endMs: t + dur
    });
    t += dur + 400;
  }
  return { segments, durationMs: t };
}

async function main(): Promise<void> {
  const repo = await getRepo();
  const sample = loadSample();

  const existing = await repo.listMeetings(SEED_OWNER_HASH, 10);
  if (existing.some((m) => m.shareSlug === 'vinxa-demo-1')) {
    console.log('[seed] Demo meetings already exist. Skipping duplicate insert.');
    return;
  }

  const seeds: SeedSpec[] = [
    {
      title: sample.notes.title,
      sourceMode: 'mic_tab',
      language: sample.language,
      speakerNames: { '1': 'Priya', '2': 'Amit' },
      summary: sample.notes.summary,
      decisions: sample.notes.decisions,
      topics: sample.notes.topics,
      shareSlug: 'vinxa-demo-1',
      lines: sample.lines,
      actions: sample.notes.action_items,
      highlights: [
        { lineIdx: 3, note: 'Pilot pricing ₹15,000/mo agreed' },
        { lineIdx: 6, note: 'Weekly active usage metric' }
      ]
    },
    {
      title: 'Sprint 14 Retro — Web Capture Pipeline',
      sourceMode: 'mic',
      language: 'en',
      speakerNames: { '1': 'Rohan', '2': 'Neha' },
      summary:
        'The engineering team reviewed Sprint 14 reliability metrics for live browser transcription. Moving from MediaRecorder to AudioWorklet cut transcription lag under 900 ms in Chrome and Edge. The team decided to add a 10-second offline reconnect buffer and enable SQLite FTS5 fallback for the Escape Velocity 2.0 demo.',
      decisions: [
        'Keep AudioWorklet 16 kHz PCM pipeline as the only capture path',
        'Enable 10-second client audio buffer during WebSocket reconnects',
        'Ship SQLite FTS5 fallback alongside Postgres for zero-wifi demo resilience'
      ],
      topics: ['latency', 'AudioWorklet', 'reconnect', 'SQLite fallback'],
      shareSlug: null,
      lines: [
        { speaker: 1, text: 'Welcome to Sprint 14 retro. First win: AudioWorklet dropped live lag below 900 milliseconds.' },
        { speaker: 2, text: 'Huge improvement over MediaRecorder blobs. Both Chrome and Edge behaved consistently.' },
        { speaker: 1, text: 'What broke during testing on venue Wi-Fi?' },
        { speaker: 2, text: 'Brief socket drops lost two seconds of speech. We need a client-side ring buffer while reconnecting.' },
        { speaker: 1, text: 'Let us cap the reconnect buffer at 10 seconds and default to exponential backoff.' },
        { speaker: 2, text: 'Also, what if the database connection drops at the expo booth?' },
        { speaker: 1, text: 'Good point. Let us keep the SQLite FTS5 fallback ready via DB_DRIVER=sqlite.' }
      ],
      actions: [
        { task: 'Implement 10-second PCM ring buffer during WebSocket reconnect', owner: 'Neha', due: 'Tomorrow' },
        { task: 'Verify Chrome and Edge tab-audio prompt wording', owner: 'Rohan', due: 'Friday' }
      ],
      highlights: [{ lineIdx: 0, note: 'Latency under 900 ms' }]
    },
    {
      title: 'Enterprise Discovery — Everest Logistics',
      sourceMode: 'mic_tab',
      language: 'en',
      speakerNames: { '1': 'Priya (You)', '2': 'Vikram (Everest)' },
      summary:
        'Discovery call with Vikram at Everest Logistics covering weekly ops calls across four regional hubs. Vikram confirmed their biggest pain is unowned action items and strict privacy requirements around storing raw audio. Vinxa Live matches their compliance posture because raw audio is discarded after transcription and recordings can be permanently deleted.',
      decisions: [
        'Position zero-audio-retention as key privacy differentiator for Everest security review',
        'Send Azure DevOps webhook payload spec to Everest IT lead'
      ],
      topics: ['enterprise discovery', 'privacy', 'Azure DevOps', 'Everest Logistics'],
      shareSlug: null,
      lines: [
        { speaker: 1, text: 'Thanks for joining Vikram. Walk us through how Everest runs weekly hub syncs today.' },
        { speaker: 2, text: 'We have twelve hubs on Google Meet, and nobody tracks who owns follow-ups.' },
        { speaker: 1, text: 'Vinxa Live captures tab audio directly in Chrome without installing any bot in your call.' },
        { speaker: 2, text: 'Our infosec team will ask whether raw call audio is stored on third-party servers.' },
        { speaker: 1, text: 'By default we stream audio to speech-to-text and discard it immediately—only the transcript is saved, and one click deletes everything permanently.' },
        { speaker: 2, text: 'That helps a lot. Can action items push straight into our Azure DevOps board?' },
        { speaker: 1, text: 'Yes, via our signed webhook payload. I will share the JSON schema after this call.' }
      ],
      actions: [
        { task: 'Email Vinxa privacy architecture & Azure DevOps webhook schema to Vikram', owner: 'Priya', due: 'Today' },
        { task: 'Schedule security review with Everest infosec team', owner: 'Vikram', due: 'Next Wednesday' }
      ],
      highlights: [{ lineIdx: 4, note: 'Zero audio persistence' }]
    }
  ];

  for (const s of seeds) {
    const meeting = await repo.createMeeting({
      title: s.title,
      sourceMode: s.sourceMode,
      language: s.language,
      ownerTokenHash: SEED_OWNER_HASH
    });
    const { segments, durationMs } = linesToSegments(s.lines);
    await repo.replaceSegments(meeting.id, segments);
    await repo.createActionItems(meeting.id, s.actions);
    for (const h of s.highlights) {
      const seg = segments[h.lineIdx];
      if (seg) await repo.addHighlight(meeting.id, seg.startMs, h.note);
    }
    await repo.updateMeeting(meeting.id, {
      status: 'ready',
      endedAt: new Date().toISOString(),
      durationMs,
      summary: s.summary,
      decisions: s.decisions,
      topics: s.topics,
      speakerNames: s.speakerNames,
      shareSlug: s.shareSlug
    });
  }

  console.log(`[seed] Inserted ${seeds.length} sample meetings.`);
}

main().catch((err) => {
  console.error('[seed] failed:', err);
  process.exit(1);
});
