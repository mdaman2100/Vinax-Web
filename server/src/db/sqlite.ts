import { mkdirSync } from 'node:fs';
import path from 'node:path';
import {
  SEED_OWNER_HASH,
  type ActionItemPatch,
  type ActionItemRow,
  type CreateMeetingInput,
  type HighlightRow,
  type MeetingFull,
  type MeetingPatch,
  type MeetingRow,
  type MeetingStatus,
  type NewActionItem,
  type NewSegment,
  type Repository,
  type SearchResult,
  type SegmentRow,
  type SourceMode
} from './types.js';
import { buildFts5Query, buildLikePattern } from './query.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

export const SQLITE_SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Untitled meeting',
  created_at TEXT NOT NULL,
  ended_at TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'recording',
  summary TEXT,
  decisions TEXT NOT NULL DEFAULT '[]',
  topics TEXT NOT NULL DEFAULT '[]',
  share_slug TEXT UNIQUE,
  source_mode TEXT NOT NULL DEFAULT 'mic',
  language TEXT NOT NULL DEFAULT 'en',
  speaker_names TEXT NOT NULL DEFAULT '{}',
  owner_token_hash TEXT NOT NULL,
  llm_error TEXT
);
CREATE INDEX IF NOT EXISTS idx_meetings_created ON meetings (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_owner ON meetings (owner_token_hash);

CREATE TABLE IF NOT EXISTS segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  speaker TEXT NOT NULL,
  text TEXT NOT NULL,
  start_ms INTEGER NOT NULL DEFAULT 0,
  end_ms INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_segments_meeting ON segments (meeting_id, start_ms);

CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
  text,
  meeting_id UNINDEXED,
  at_ms UNINDEXED,
  seg_id UNINDEXED
);

CREATE TABLE IF NOT EXISTS action_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  task TEXT NOT NULL,
  owner TEXT NOT NULL DEFAULT 'Unassigned',
  due TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_action_items_meeting ON action_items (meeting_id);

CREATE TABLE IF NOT EXISTS highlights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  at_ms INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_highlights_meeting ON highlights (meeting_id, at_ms);
`;

type BetterSqlite3 = {
  default: new (filename: string) => any;
};

function parseJsonArray(v: unknown): string[] {
  try {
    const parsed = typeof v === 'string' ? JSON.parse(v) : v;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseJsonRecord(v: unknown): Record<string, string> {
  try {
    const parsed = typeof v === 'string' ? JSON.parse(v) : v;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, val] of Object.entries(parsed as Record<string, unknown>)) {
        out[k] = String(val);
      }
      return out;
    }
  } catch {
    /* ignore */
  }
  return {};
}

export class SqliteRepository implements Repository {
  private db!: any;

  constructor(private readonly filePath: string) {}

  async init(): Promise<this> {
    const resolved = path.resolve(this.filePath);
    mkdirSync(path.dirname(resolved), { recursive: true });

    try {
      const mod = (await import('better-sqlite3')) as unknown as BetterSqlite3;
      this.db = new mod.default(resolved);
    } catch {
      try {
        const nodeSqlite = (await import('node:sqlite')) as unknown as {
          DatabaseSync: new (filename: string) => any;
        };
        this.db = new nodeSqlite.DatabaseSync(resolved);
      } catch {
        throw new Error(
          'SQLite driver unavailable. Use Node >= 22.5 (built-in node:sqlite) or install better-sqlite3.'
        );
      }
    }

    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SQLITE_SCHEMA);
    return this;
  }

  private runInTx(fn: () => void): void {
    this.db.exec('BEGIN');
    try {
      fn();
      this.db.exec('COMMIT');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        /* ignore */
      }
      throw err;
    }
  }

  async ping(): Promise<boolean> {
    this.db.prepare('SELECT 1').get();
    return true;
  }

  private rowToMeeting(r: any): MeetingRow {
    return {
      id: r.id,
      title: r.title,
      createdAt: r.created_at,
      endedAt: r.ended_at ?? null,
      durationMs: Number(r.duration_ms ?? 0),
      status: r.status as MeetingStatus,
      summary: r.summary ?? null,
      decisions: parseJsonArray(r.decisions),
      topics: parseJsonArray(r.topics),
      shareSlug: r.share_slug ?? null,
      sourceMode: r.source_mode as SourceMode,
      language: r.language,
      speakerNames: parseJsonRecord(r.speaker_names),
      ownerTokenHash: r.owner_token_hash,
      llmError: r.llm_error ?? null
    };
  }

  async createMeeting(input: CreateMeetingInput): Promise<MeetingRow> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO meetings (id, title, created_at, source_mode, language, owner_token_hash)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.title ?? 'Untitled meeting',
        createdAt,
        input.sourceMode,
        input.language,
        input.ownerTokenHash
      );
    return (await this.getMeeting(id))!;
  }

  async getMeeting(id: string): Promise<MeetingRow | null> {
    const r = this.db.prepare('SELECT * FROM meetings WHERE id = ?').get(id);
    return r ? this.rowToMeeting(r) : null;
  }

  async getMeetingBySlug(slug: string): Promise<MeetingRow | null> {
    const r = this.db.prepare('SELECT * FROM meetings WHERE share_slug = ?').get(slug);
    return r ? this.rowToMeeting(r) : null;
  }

  async getMeetingFull(id: string): Promise<MeetingFull | null> {
    const meeting = await this.getMeeting(id);
    if (!meeting) return null;
    const [segments, actionItems, highlights] = await Promise.all([
      this.getSegments(id),
      this.getActionItems(id),
      this.getHighlights(id)
    ]);
    return { meeting, segments, actionItems, highlights };
  }

  async listMeetings(ownerHash: string, limit = 50): Promise<MeetingRow[]> {
    const rows = this.db
      .prepare(
        `SELECT * FROM meetings
         WHERE owner_token_hash = ? OR owner_token_hash = ?
         ORDER BY created_at DESC LIMIT ?`
      )
      .all(ownerHash, SEED_OWNER_HASH, limit);
    return rows.map((r: any) => this.rowToMeeting(r));
  }

  async updateMeeting(id: string, patch: MeetingPatch): Promise<MeetingRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    const push = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = ?`);
    };

    if (patch.title !== undefined) push('title', patch.title);
    if (patch.status !== undefined) push('status', patch.status);
    if (patch.summary !== undefined) push('summary', patch.summary);
    if (patch.decisions !== undefined) push('decisions', JSON.stringify(patch.decisions));
    if (patch.topics !== undefined) push('topics', JSON.stringify(patch.topics));
    if (patch.speakerNames !== undefined) push('speaker_names', JSON.stringify(patch.speakerNames));
    if (patch.shareSlug !== undefined) push('share_slug', patch.shareSlug);
    if (patch.endedAt !== undefined) push('ended_at', patch.endedAt);
    if (patch.durationMs !== undefined) push('duration_ms', patch.durationMs);
    if (patch.llmError !== undefined) push('llm_error', patch.llmError);

    if (sets.length === 0) return this.getMeeting(id);
    params.push(id);
    this.db.prepare(`UPDATE meetings SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    return this.getMeeting(id);
  }

  async deleteMeeting(id: string): Promise<void> {
    this.runInTx(() => {
      this.db.prepare('DELETE FROM highlights WHERE meeting_id = ?').run(id);
      this.db.prepare('DELETE FROM action_items WHERE meeting_id = ?').run(id);
      this.db.prepare('DELETE FROM segments_fts WHERE meeting_id = ?').run(id);
      this.db.prepare('DELETE FROM segments WHERE meeting_id = ?').run(id);
      this.db.prepare('DELETE FROM meetings WHERE id = ?').run(id);
    });
  }

  async replaceSegments(meetingId: string, segments: NewSegment[]): Promise<void> {
    this.runInTx(() => {
      this.db.prepare('DELETE FROM segments_fts WHERE meeting_id = ?').run(meetingId);
      this.db.prepare('DELETE FROM segments WHERE meeting_id = ?').run(meetingId);
      const insert = this.db.prepare(
        'INSERT INTO segments (meeting_id, speaker, text, start_ms, end_ms) VALUES (?, ?, ?, ?, ?)'
      );
      const insertFts = this.db.prepare(
        'INSERT INTO segments_fts (text, meeting_id, at_ms, seg_id) VALUES (?, ?, ?, ?)'
      );
      for (const s of segments) {
        const info = insert.run(meetingId, s.speaker, s.text, s.startMs, s.endMs);
        insertFts.run(s.text, meetingId, s.startMs, Number(info.lastInsertRowid));
      }
    });
  }

  async getSegments(meetingId: string): Promise<SegmentRow[]> {
    return this.db
      .prepare(
        'SELECT id, meeting_id, speaker, text, start_ms, end_ms FROM segments WHERE meeting_id = ? ORDER BY start_ms, id'
      )
      .all(meetingId)
      .map((r: any) => ({
        id: Number(r.id),
        meetingId: r.meeting_id,
        speaker: r.speaker,
        text: r.text,
        startMs: Number(r.start_ms),
        endMs: Number(r.end_ms)
      }));
  }

  async createActionItems(meetingId: string, items: NewActionItem[]): Promise<void> {
    const insert = this.db.prepare(
      'INSERT INTO action_items (meeting_id, task, owner, due, done, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    );
    const now = new Date().toISOString();
    for (const item of items) {
      insert.run(meetingId, item.task, item.owner || 'Unassigned', item.due, now);
    }
  }

  async deleteActionItemsForMeeting(meetingId: string): Promise<void> {
    this.db.prepare('DELETE FROM action_items WHERE meeting_id = ?').run(meetingId);
  }

  async getActionItems(meetingId: string): Promise<ActionItemRow[]> {
    return this.db
      .prepare(
        'SELECT id, meeting_id, task, owner, due, done FROM action_items WHERE meeting_id = ? ORDER BY id'
      )
      .all(meetingId)
      .map((r: any) => ({
        id: Number(r.id),
        meetingId: r.meeting_id,
        task: r.task,
        owner: r.owner,
        due: r.due ?? null,
        done: Boolean(r.done)
      }));
  }

  async updateActionItem(id: number, patch: ActionItemPatch): Promise<ActionItemRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    if (patch.task !== undefined) {
      sets.push('task = ?');
      params.push(patch.task);
    }
    if (patch.owner !== undefined) {
      sets.push('owner = ?');
      params.push(patch.owner);
    }
    if (patch.due !== undefined) {
      sets.push('due = ?');
      params.push(patch.due);
    }
    if (patch.done !== undefined) {
      sets.push('done = ?');
      params.push(patch.done ? 1 : 0);
    }
    if (sets.length === 0) return null;
    params.push(id);
    this.db.prepare(`UPDATE action_items SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    const r = this.db
      .prepare('SELECT id, meeting_id, task, owner, due, done FROM action_items WHERE id = ?')
      .get(id);
    return r
      ? {
          id: Number(r.id),
          meetingId: r.meeting_id,
          task: r.task,
          owner: r.owner,
          due: r.due ?? null,
          done: Boolean(r.done)
        }
      : null;
  }

  async getActionItemOwnerHash(id: number): Promise<string | null> {
    const r = this.db
      .prepare(
        'SELECT m.owner_token_hash FROM action_items ai JOIN meetings m ON m.id = ai.meeting_id WHERE ai.id = ?'
      )
      .get(id);
    return r ? String(r.owner_token_hash) : null;
  }

  async addHighlight(meetingId: string, atMs: number, note: string): Promise<HighlightRow> {
    const createdAt = new Date().toISOString();
    const info = this.db
      .prepare('INSERT INTO highlights (meeting_id, at_ms, note, created_at) VALUES (?, ?, ?, ?)')
      .run(meetingId, atMs, note, createdAt);
    return {
      id: Number(info.lastInsertRowid),
      meetingId,
      atMs,
      note,
      createdAt
    };
  }

  async getHighlights(meetingId: string): Promise<HighlightRow[]> {
    return this.db
      .prepare(
        'SELECT id, meeting_id, at_ms, note, created_at FROM highlights WHERE meeting_id = ? ORDER BY at_ms, id'
      )
      .all(meetingId)
      .map((r: any) => ({
        id: Number(r.id),
        meetingId: r.meeting_id,
        atMs: Number(r.at_ms),
        note: r.note,
        createdAt: r.created_at
      }));
  }

  async setShareSlug(id: string, slug: string | null): Promise<void> {
    this.db.prepare('UPDATE meetings SET share_slug = ? WHERE id = ?').run(slug, id);
  }

  private ownerIds(ownerHash: string): string[] {
    return this.db
      .prepare('SELECT id FROM meetings WHERE owner_token_hash = ? OR owner_token_hash = ?')
      .all(ownerHash, SEED_OWNER_HASH)
      .map((r: any) => r.id);
  }

  async search(ownerHash: string, q: string, limit = 30): Promise<SearchResult> {
    const like = buildLikePattern(q);
    const result: SearchResult = { meetings: [], matches: [] };
    const ids = this.ownerIds(ownerHash);
    if (ids.length === 0) return result;
    const placeholders = ids.map(() => '?').join(',');
    const seenMeetingIds = new Set<string>();

    const meetings = this.db
      .prepare(
        `SELECT * FROM meetings
         WHERE id IN (${placeholders}) AND (title LIKE ? OR summary LIKE ?)
         ORDER BY created_at DESC LIMIT 10`
      )
      .all(...ids, like, like);

    for (const r of meetings) {
      const m = this.rowToMeeting(r);
      seenMeetingIds.add(m.id);
      result.meetings.push(m);
      const needle = q.trim().toLowerCase();
      if (needle && m.title.toLowerCase().includes(needle)) {
        result.matches.push({
          meetingId: m.id,
          kind: 'title',
          segmentId: null,
          atMs: null,
          snippet: m.title
        });
      }
      if (needle && m.summary && m.summary.toLowerCase().includes(needle)) {
        result.matches.push({
          meetingId: m.id,
          kind: 'summary',
          segmentId: null,
          atMs: null,
          snippet: m.summary.slice(0, 220)
        });
      }
    }

    const ftsQuery = buildFts5Query(q);
    if (ftsQuery.length > 0) {
      const segs = this.db
        .prepare(
          `SELECT seg_id, meeting_id, at_ms,
                  snippet(segments_fts, 0, '<mark>', '</mark>', '…', 14) AS snip
           FROM segments_fts
           WHERE segments_fts MATCH ? AND meeting_id IN (${placeholders})
           ORDER BY rank LIMIT ?`
        )
        .all(ftsQuery, ...ids, limit);
      for (const r of segs) {
        result.matches.push({
          meetingId: r.meeting_id,
          kind: 'transcript',
          segmentId: Number(r.seg_id),
          atMs: Number(r.at_ms),
          snippet: String(r.snip)
        });
        if (!seenMeetingIds.has(r.meeting_id)) {
          const m = await this.getMeeting(r.meeting_id);
          if (m) {
            seenMeetingIds.add(m.id);
            result.meetings.push(m);
          }
        }
      }
    }

    const actions = this.db
      .prepare(
        `SELECT ai.id, ai.meeting_id, ai.task, ai.owner
         FROM action_items ai
         WHERE ai.meeting_id IN (${placeholders}) AND (ai.task LIKE ? OR ai.owner LIKE ?)
         ORDER BY ai.id DESC LIMIT 10`
      )
      .all(...ids, like, like);
    for (const r of actions) {
      result.matches.push({
        meetingId: r.meeting_id,
        kind: 'action',
        segmentId: null,
        atMs: null,
        snippet: `${r.task} — ${r.owner}`
      });
      if (!seenMeetingIds.has(r.meeting_id)) {
        const m = await this.getMeeting(r.meeting_id);
        if (m) {
          seenMeetingIds.add(m.id);
          result.meetings.push(m);
        }
      }
    }

    return result;
  }

  async topSegmentsForAsk(
    ownerHash: string,
    q: string,
    limit = 12
  ): Promise<Array<SegmentRow & { meetingTitle: string }>> {
    const ids = this.ownerIds(ownerHash);
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    const ftsQuery = buildFts5Query(q);
    if (!ftsQuery) return [];
    const rows = this.db
      .prepare(
        `SELECT s.id, s.meeting_id, s.speaker, s.text, s.start_ms, s.end_ms, m.title AS meeting_title
         FROM segments_fts f
         JOIN segments s ON s.id = f.seg_id
         JOIN meetings m ON m.id = s.meeting_id
         WHERE segments_fts MATCH ? AND f.meeting_id IN (${placeholders})
         ORDER BY rank LIMIT ?`
      )
      .all(ftsQuery, ...ids, limit);
    return rows.map((r: any) => ({
      id: Number(r.id),
      meetingId: r.meeting_id,
      speaker: r.speaker,
      text: r.text,
      startMs: Number(r.start_ms),
      endMs: Number(r.end_ms),
      meetingTitle: r.meeting_title
    }));
  }

  async topSummariesForAsk(
    ownerHash: string,
    q: string,
    limit = 3
  ): Promise<Array<{ id: string; title: string; summary: string }>> {
    const ids = this.ownerIds(ownerHash);
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    return this.db
      .prepare(
        `SELECT id, title, summary FROM meetings
         WHERE id IN (${placeholders}) AND summary IS NOT NULL AND summary LIKE ?
         ORDER BY created_at DESC LIMIT ?`
      )
      .all(...ids, buildLikePattern(q), limit);
  }
}
