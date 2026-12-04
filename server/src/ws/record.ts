import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import { getRepo } from '../db/index.js';
import { SEED_OWNER_HASH } from '../db/types.js';
import { createSttSession, type SttEvent, type SttSession } from '../stt/index.js';
import { generateAndSaveNotes } from '../llm/summarize.js';
import type { Participant } from '../llm/prompts.js';
import { sha256Hex } from '../utils/crypto.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function attachRecordWs(server: Server): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws/record') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, url);
    });
  });

  wss.on('connection', (ws: WebSocket, _req: IncomingMessage, url: URL) => {
    void handleConnection(ws, url);
  });
}

async function handleConnection(ws: WebSocket, url: URL): Promise<void> {
  const repo = await getRepo();
  const send = (obj: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
    }
  };

  const meetingId = url.searchParams.get('meetingId') ?? '';
  const language = url.searchParams.get('language') ?? 'en';
  const mode = url.searchParams.get('mode') ?? 'mic';
  const token = url.searchParams.get('token') ?? '';

  const fail = (code: number, reason: string) => {
    ws.close(code, reason.slice(0, 100));
  };

  if (!UUID_RE.test(meetingId)) return fail(4400, 'meetingId must be a uuid');
  const meeting = await repo.getMeeting(meetingId);
  if (!meeting) return fail(4404, 'Meeting not found');
  if (
    meeting.ownerTokenHash !== sha256Hex(token) &&
    meeting.ownerTokenHash !== SEED_OWNER_HASH
  ) {
    return fail(4401, 'Invalid owner token');
  }
  if (meeting.status !== 'recording') return fail(4409, `Meeting already ${meeting.status}`);

  const channels: 1 | 2 = mode === 'mic_tab' ? 2 : 1;
  send({ type: 'ready' });

  let session: SttSession | null = null;
  let paused = false;
  let ended = false;
  let audioMs = 0;
  // Preserve already-saved segments if the client reconnected mid-meeting
  const existingSegments = await repo.getSegments(meetingId);
  const segments: SttEvent[] = existingSegments.map((s) => ({
    kind: 'final',
    speaker: Number(s.speaker) || 1,
    text: s.text,
    startMs: s.startMs,
    endMs: s.endMs,
    channel: 1
  }));

  const pushEvent = (ev: SttEvent) => {
    if (ev.kind === 'final') segments.push(ev);
    send({
      type: ev.kind,
      speaker: ev.speaker,
      text: ev.text,
      startMs: ev.startMs,
      endMs: ev.endMs,
      channel: ev.channel
    });
  };

  const persistAndSummarize = async (
    speakerNames: Record<string, string>,
    outputLanguage: string | undefined,
    participants: Participant[],
    emitEvents: boolean
  ) => {
    if (ended) return;
    ended = true;

    const finals = session ? await session.finish() : [];
    for (const ev of finals) {
      if (emitEvents) pushEvent(ev);
      else segments.push(ev);
    }

    await repo.replaceSegments(
      meetingId,
      segments.map((s) => ({
        speaker: String(s.speaker),
        text: s.text,
        startMs: s.startMs,
        endMs: s.endMs
      }))
    );

    const lastEnd = segments.reduce((max, s) => Math.max(max, s.endMs), 0);
    await repo.updateMeeting(meetingId, {
      endedAt: new Date().toISOString(),
      durationMs: Math.max(audioMs, lastEnd),
      status: 'processing',
      speakerNames
    });

    if (emitEvents) {
      send({ type: 'stopped', meetingId, segmentCount: segments.length });
    }
    await generateAndSaveNotes(
      repo,
      meetingId,
      outputLanguage,
      (e) => {
        if (emitEvents) send(e);
      },
      participants
    );
  };

  let msgCount = 0;
  let msgWindowStart = Date.now();

  ws.on('message', (data: RawData, isBinary: boolean) => {
    const now = Date.now();
    if (now - msgWindowStart > 1000) {
      msgWindowStart = now;
      msgCount = 0;
    }
    msgCount += 1;
    if (msgCount > 200) {
      ws.close(4429, 'Too many messages');
      return;
    }

    if (isBinary) {
      if (ended || !session) return;
      const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      if (!paused) {
        session.sendAudio(buf);
        const frames = Math.floor(buf.length / (2 * channels));
        audioMs += Math.round((frames / 16000) * 1000);
      }
      return;
    }

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(data)) as Record<string, unknown>;
    } catch {
      send({ type: 'error', message: 'Invalid JSON control frame' });
      return;
    }

    switch (msg.type) {
      case 'start': {
        if (session) {
          send({ type: 'status', status: 'live' });
          return;
        }
        const initialNames = sanitizeNames(msg.speakerNames);
        if (Object.keys(initialNames).length > 0) {
          repo.updateMeeting(meetingId, { speakerNames: initialNames }).catch(() => {});
        }
        const offsetMs = Number(msg.offsetMs) || 0;
        session = createSttSession({
          language,
          channels,
          offsetMs,
          onEvent: pushEvent,
          onError: (message) => send({ type: 'error', message }),
          onNotice: (message) => send({ type: 'notice', message })
        });
        send({ type: 'status', status: 'live' });
        return;
      }
      case 'pause':
        paused = true;
        session?.pause();
        send({ type: 'status', status: 'paused' });
        return;
      case 'resume':
        paused = false;
        session?.resume();
        send({ type: 'status', status: 'live' });
        return;
      case 'highlight': {
        const atMs = Math.max(0, Math.round(Number(msg.atMs) || 0));
        const note = String(msg.note ?? '').slice(0, 200);
        repo
          .addHighlight(meetingId, atMs, note)
          .then((highlight) => send({ type: 'highlight_saved', highlight }))
          .catch(() => send({ type: 'error', message: 'Could not save highlight' }));
        return;
      }
      case 'rename': {
        const names = sanitizeNames(msg.speakerNames);
        repo.updateMeeting(meetingId, { speakerNames: names }).catch(() => {});
        return;
      }
      case 'stop': {
        const names = sanitizeNames(msg.speakerNames);
        const outLang =
          typeof msg.outputLanguage === 'string' && msg.outputLanguage.trim().length > 0
            ? msg.outputLanguage.trim().slice(0, 30)
            : undefined;
        const participants = sanitizeParticipants(msg.participants);
        void persistAndSummarize(names, outLang, participants, true);
        return;
      }
      default:
        send({ type: 'error', message: `Unknown control type: ${String(msg.type)}` });
    }
  });

  ws.on('close', () => {
    if (ended) return;
    // Save segments on unexpected disconnect so a reconnect or page reload keeps progress.
    ended = true;
    void (async () => {
      try {
        const finals = session ? await session.finish() : [];
        for (const ev of finals) segments.push(ev);
        await repo.replaceSegments(
          meetingId,
          segments.map((s) => ({
            speaker: String(s.speaker),
            text: s.text,
            startMs: s.startMs,
            endMs: s.endMs
          }))
        );
      } catch {
        /* best effort */
      }
    })();
  });
}

function sanitizeNames(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (/^[0-9]{1,2}$/.test(k) && typeof val === 'string') {
      out[k] = val.slice(0, 40);
    }
  }
  return out;
}

function sanitizeParticipants(v: unknown): Participant[] {
  if (!Array.isArray(v)) return [];
  const out: Participant[] = [];
  for (const item of v.slice(0, 20)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 60) : '';
    const email = typeof rec.email === 'string' ? rec.email.trim().slice(0, 120) : '';
    if (name && /^\S+@\S+\.\S+$/.test(email)) {
      out.push({ name, email });
    }
  }
  return out;
}
