import { Pool, type QueryResultRow } from 'pg';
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
import { buildLikePattern, buildPostgresQuery } from './query.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

interface MeetingDbRow extends QueryResultRow {
  id: string;
  title: string;
  created_at: Date | string;
  ended_at: Date | string | null;
  duration_ms: number;
  status: string;
  summary: string | null;
  decisions: unknown;
  topics: unknown;
  share_slug: string | null;
  source_mode: string;
  language: string;
  speaker_names: unknown;
  owner_token_hash: string;
  llm_error: string | null;
}

function parseJsonArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonRecord(v: unknown): Record<string, string> {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) out[k] = String(val);
    return out;
  }
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const out: Record<string, string> = {};
        for (const [k, val] of Object.entries(parsed as Record<string, unknown>)) out[k] = String(val);
        return out;
      }
    } catch {
      /* ignore */
    }
  }
  return {};
}

function iso(v: Date | string): string {
  return v instanceof Date ? v.toISOString() : new Date(v).toISOString();
}

export class PostgresRepository implements Repository {
  private pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl, max: 5 });
  }

  async ping(): Promise<boolean> {
    await this.pool.query('SELECT 1');
    return true;
  }

  private rowToMeeting(r: MeetingDbRow): MeetingRow {
    return {
      id: r.id,
      title: r.title,
      createdAt: iso(r.created_at),
      endedAt: r.ended_at ? iso(r.ended_at) : null,
      durationMs: Number(r.duration_ms ?? 0),
      status: r.status as MeetingStatus,
      summary: r.summary,
      decisions: parseJsonArray(r.decisions),
      topics: parseJsonArray(r.topics),
      shareSlug: r.share_slug,
      sourceMode: r.source_mode as SourceMode,
      language: r.language,
      speakerNames: parseJsonRecord(r.speaker_names),
      ownerTokenHash: r.owner_token_hash,
      llmError: r.llm_error
    };
  }

  async createMeeting(input: CreateMeetingInput): Promise<MeetingRow> {
    const res = await this.pool.query(
      `INSERT INTO meetings (title, source_mode, language, owner_token_hash)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [input.title ?? 'Untitled meeting', input.sourceMode, input.language, input.ownerTokenHash]
    );
    return this.rowToMeeting(res.rows[0] as MeetingDbRow);
  }

  async getMeeting(id: string): Promise<MeetingRow | null> {
    const res = await this.pool.query('SELECT * FROM meetings WHERE id = $1', [id]);
    return res.rows[0] ? this.rowToMeeting(res.rows[0] as MeetingDbRow) : null;
  }

  async getMeetingBySlug(slug: string): Promise<MeetingRow | null> {
    const res = await this.pool.query('SELECT * FROM meetings WHERE share_slug = $1', [slug]);
    return res.rows[0] ? this.rowToMeeting(res.rows[0] as MeetingDbRow) : null;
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
    const res = await this.pool.query(
      `SELECT * FROM meetings
       WHERE owner_token_hash = $1 OR owner_token_hash = $2
       ORDER BY created_at DESC LIMIT $3`,
      [ownerHash, SEED_OWNER_HASH, limit]
    );
    return res.rows.map((r) => this.rowToMeeting(r as MeetingDbRow));
  }

  async updateMeeting(id: string, patch: MeetingPatch): Promise<MeetingRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    const push = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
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
    const res = await this.pool.query(
      `UPDATE meetings SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    return res.rows[0] ? this.rowToMeeting(res.rows[0] as MeetingDbRow) : null;
  }

  async deleteMeeting(id: string): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM highlights WHERE meeting_id = $1', [id]);
      await client.query('DELETE FROM action_items WHERE meeting_id = $1', [id]);
      await client.query('DELETE FROM segments WHERE meeting_id = $1', [id]);
      await client.query('DELETE FROM meetings WHERE id = $1', [id]);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async replaceSegments(meetingId: string, segments: NewSegment[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM segments WHERE meeting_id = $1', [meetingId]);
      for (const s of segments) {
        await client.query(
          `INSERT INTO segments (meeting_id, speaker, text, start_ms, end_ms)
           VALUES ($1, $2, $3, $4, $5)`,
          [meetingId, s.speaker, s.text, s.startMs, s.endMs]
        );
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async getSegments(meetingId: string): Promise<SegmentRow[]> {
    const res = await this.pool.query(
      'SELECT id, meeting_id, speaker, text, start_ms, end_ms FROM segments WHERE meeting_id = $1 ORDER BY start_ms, id',
      [meetingId]
    );
    return res.rows.map((r: any) => ({
      id: Number(r.id),
      meetingId: r.meeting_id,
      speaker: r.speaker,
      text: r.text,
      startMs: Number(r.start_ms),
      endMs: Number(r.end_ms)
    }));
  }

  async createActionItems(meetingId: string, items: NewActionItem[]): Promise<void> {
    for (const item of items) {
      await this.pool.query(
        'INSERT INTO action_items (meeting_id, task, owner, due) VALUES ($1, $2, $3, $4)',
        [meetingId, item.task, item.owner || 'Unassigned', item.due]
      );
    }
  }

  async deleteActionItemsForMeeting(meetingId: string): Promise<void> {
    await this.pool.query('DELETE FROM action_items WHERE meeting_id = $1', [meetingId]);
  }

  async getActionItems(meetingId: string): Promise<ActionItemRow[]> {
    const res = await this.pool.query(
      'SELECT id, meeting_id, task, owner, due, done FROM action_items WHERE meeting_id = $1 ORDER BY id',
      [meetingId]
    );
    return res.rows.map((r: any) => ({
      id: Number(r.id),
      meetingId: r.meeting_id,
      task: r.task,
      owner: r.owner,
      due: r.due,
      done: Boolean(r.done)
    }));
  }

  async updateActionItem(id: number, patch: ActionItemPatch): Promise<ActionItemRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [];
    const push = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };
    if (patch.task !== undefined) push('task', patch.task);
    if (patch.owner !== undefined) push('owner', patch.owner);
    if (patch.due !== undefined) push('due', patch.due);
    if (patch.done !== undefined) push('done', patch.done);
    if (sets.length === 0) return null;

    params.push(id);
    const res = await this.pool.query(
      `UPDATE action_items SET ${sets.join(', ')} WHERE id = $${params.length}
       RETURNING id, meeting_id, task, owner, due, done`,
      params
    );
    const r = res.rows[0] as any;
    return r
      ? {
          id: Number(r.id),
          meetingId: r.meeting_id,
          task: r.task,
          owner: r.owner,
          due: r.due,
          done: Boolean(r.done)
        }
      : null;
  }

  async getActionItemOwnerHash(id: number): Promise<string | null> {
    const res = await this.pool.query(
      `SELECT m.owner_token_hash FROM action_items ai
       JOIN meetings m ON m.id = ai.meeting_id WHERE ai.id = $1`,
      [id]
    );
    return res.rows[0] ? String((res.rows[0] as any).owner_token_hash) : null;
  }

  async addHighlight(meetingId: string, atMs: number, note: string): Promise<HighlightRow> {
    const res = await this.pool.query(
      `INSERT INTO highlights (meeting_id, at_ms, note) VALUES ($1, $2, $3)
       RETURNING id, meeting_id, at_ms, note, created_at`,
      [meetingId, atMs, note]
    );
    const r = res.rows[0] as any;
    return {
      id: Number(r.id),
      meetingId: r.meeting_id,
      atMs: Number(r.at_ms),
      note: r.note,
      createdAt: iso(r.created_at)
    };
  }

  async getHighlights(meetingId: string): Promise<HighlightRow[]> {
    const res = await this.pool.query(
      'SELECT id, meeting_id, at_ms, note, created_at FROM highlights WHERE meeting_id = $1 ORDER BY at_ms, id',
      [meetingId]
    );
    return res.rows.map((r: any) => ({
      id: Number(r.id),
      meetingId: r.meeting_id,
      atMs: Number(r.at_ms),
      note: r.note,
      createdAt: iso(r.created_at)
    }));
  }

  async setShareSlug(id: string, slug: string | null): Promise<void> {
    await this.pool.query('UPDATE meetings SET share_slug = $2 WHERE id = $1', [id, slug]);
  }

  async search(ownerHash: string, q: string, limit = 30): Promise<SearchResult> {
    const text = buildPostgresQuery(q);
    const like = buildLikePattern(q);
    const result: SearchResult = { meetings: [], matches: [] };
    const seenMeetingIds = new Set<string>();

    const meetingsRes = await this.pool.query(
      `SELECT *, GREATEST(similarity(title, $2), similarity(COALESCE(summary, ''), $2)) AS score
       FROM meetings
       WHERE (owner_token_hash = $1 OR owner_token_hash = $3)
         AND (title ILIKE $4 OR summary ILIKE $4 OR similarity(title, $2) > 0.2 OR similarity(COALESCE(summary, ''), $2) > 0.2)
       ORDER BY score DESC, created_at DESC LIMIT 10`,
      [ownerHash, text, SEED_OWNER_HASH, like]
    );

    for (const row of meetingsRes.rows as MeetingDbRow[]) {
      const m = this.rowToMeeting(row);
      seenMeetingIds.add(m.id);
      result.meetings.push(m);
      if (text.length > 0 && m.title.toLowerCase().includes(text.toLowerCase())) {
        result.matches.push({
          meetingId: m.id,
          kind: 'title',
          segmentId: null,
          atMs: null,
          snippet: m.title
        });
      }
      if (m.summary && text.length > 0 && m.summary.toLowerCase().includes(text.toLowerCase())) {
        result.matches.push({
          meetingId: m.id,
          kind: 'summary',
          segmentId: null,
          atMs: null,
          snippet: m.summary.slice(0, 220)
        });
      }
    }

    if (text.length > 0) {
      const segRes = await this.pool.query(
        `WITH q AS (SELECT plainto_tsquery('simple', $2) AS query)
         SELECT s.id AS segment_id, s.meeting_id, s.start_ms,
                ts_headline('simple', s.text, q.query,
                  'StartSel=<mark>,StopSel=</mark>,MaxWords=35,MinWords=15,MaxFragments=2') AS snippet
         FROM segments s JOIN meetings m ON m.id = s.meeting_id, q
         WHERE (m.owner_token_hash = $1 OR m.owner_token_hash = $3) AND s.tsv @@ q.query
         ORDER BY ts_rank(s.tsv, q.query) DESC LIMIT $4`,
        [ownerHash, text, SEED_OWNER_HASH, limit]
      );

      const segRows =
        segRes.rows.length > 0
          ? segRes.rows
          : (
              await this.pool.query(
                `SELECT s.id AS segment_id, s.meeting_id, s.start_ms, s.text AS snippet
                 FROM segments s JOIN meetings m ON m.id = s.meeting_id
                 WHERE (m.owner_token_hash = $1 OR m.owner_token_hash = $3)
                   AND (s.text ILIKE $5 OR similarity(s.text, $2) > 0.25)
                 ORDER BY similarity(s.text, $2) DESC LIMIT $4`,
                [ownerHash, text, SEED_OWNER_HASH, limit, like]
              )
            ).rows;

      for (const r of segRows as any[]) {
        result.matches.push({
          meetingId: r.meeting_id,
          kind: 'transcript',
          segmentId: Number(r.segment_id),
          atMs: Number(r.start_ms),
          snippet: String(r.snippet).slice(0, 260)
        });
        if (!seenMeetingIds.has(r.meeting_id)) {
          const m = await this.getMeeting(r.meeting_id);
          if (m) {
            seenMeetingIds.add(m.id);
            result.meetings.push(m);
          }
        }
      }

      const actRes = await this.pool.query(
        `SELECT ai.id, ai.meeting_id, ai.task, ai.owner
         FROM action_items ai JOIN meetings m ON m.id = ai.meeting_id
         WHERE (m.owner_token_hash = $1 OR m.owner_token_hash = $3)
           AND (ai.task ILIKE $2 OR ai.owner ILIKE $2)
         ORDER BY ai.id DESC LIMIT 10`,
        [ownerHash, like, SEED_OWNER_HASH]
      );
      for (const r of actRes.rows as any[]) {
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
    }

    return result;
  }

  async topSegmentsForAsk(
    ownerHash: string,
    q: string,
    limit = 12
  ): Promise<Array<SegmentRow & { meetingTitle: string }>> {
    const text = buildPostgresQuery(q);
    if (!text) return [];

    const fts = await this.pool.query(
      `WITH q AS (SELECT plainto_tsquery('simple', $2) AS query)
       SELECT s.id, s.meeting_id, s.speaker, s.text, s.start_ms, s.end_ms, m.title AS meeting_title
       FROM segments s JOIN meetings m ON m.id = s.meeting_id, q
       WHERE (m.owner_token_hash = $1 OR m.owner_token_hash = $3) AND s.tsv @@ q.query
       ORDER BY ts_rank(s.tsv, q.query) DESC LIMIT $4`,
      [ownerHash, text, SEED_OWNER_HASH, limit]
    );
    if (fts.rows.length > 0) return fts.rows.map(mapAskSegment);

    const tri = await this.pool.query(
      `SELECT s.id, s.meeting_id, s.speaker, s.text, s.start_ms, s.end_ms, m.title AS meeting_title
       FROM segments s JOIN meetings m ON m.id = s.meeting_id
       WHERE (m.owner_token_hash = $1 OR m.owner_token_hash = $3) AND similarity(s.text, $2) > 0.2
       ORDER BY similarity(s.text, $2) DESC LIMIT $4`,
      [ownerHash, text, SEED_OWNER_HASH, limit]
    );
    return tri.rows.map(mapAskSegment);
  }

  async topSummariesForAsk(
    ownerHash: string,
    q: string,
    limit = 3
  ): Promise<Array<{ id: string; title: string; summary: string }>> {
    const like = buildLikePattern(q);
    const res = await this.pool.query(
      `SELECT id, title, summary FROM meetings
       WHERE (owner_token_hash = $1 OR owner_token_hash = $2)
         AND summary IS NOT NULL
         AND (summary ILIKE $3 OR similarity(summary, $4) > 0.15)
       ORDER BY created_at DESC LIMIT $5`,
      [ownerHash, SEED_OWNER_HASH, like, buildPostgresQuery(q), limit]
    );
    return res.rows.map((r: any) => ({ id: r.id, title: r.title, summary: r.summary }));
  }
}

function mapAskSegment(r: any): SegmentRow & { meetingTitle: string } {
  return {
    id: Number(r.id),
    meetingId: r.meeting_id,
    speaker: r.speaker,
    text: r.text,
    startMs: Number(r.start_ms),
    endMs: Number(r.end_ms),
    meetingTitle: r.meeting_title
  };
}
