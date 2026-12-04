import { describe, expect, it } from 'vitest';
import { meetingToMarkdown } from './markdown';
import type { MeetingFull } from './types';

describe('meetingToMarkdown', () => {
  it('formats title, metadata, summary, decisions, action items checkboxes, and transcript', () => {
    const full: MeetingFull = {
      meeting: {
        id: '11111111-1111-1111-1111-111111111111',
        title: 'Pilot Pricing Review',
        createdAt: '2026-12-04T10:00:00.000Z',
        endedAt: '2026-12-04T10:15:00.000Z',
        durationMs: 900_000,
        status: 'ready',
        summary: 'Agreed on ₹15k flat pilot pricing.',
        decisions: ['Launch 2-week pilot with 5 customers'],
        topics: ['pricing'],
        shareSlug: null,
        sourceMode: 'mic_tab',
        language: 'en',
        speakerNames: { '1': 'Priya', '2': 'Amit' },
        llmError: null
      },
      segments: [
        { id: 1, meetingId: '1', speaker: '1', text: 'Let us finalize pricing.', startMs: 3000, endMs: 5000 },
        { id: 2, meetingId: '1', speaker: '2', text: 'Flat 15k per month.', startMs: 8000, endMs: 11000 }
      ],
      actionItems: [
        { id: 1, meetingId: '1', task: 'Draft one-pager', owner: 'Amit', due: 'Friday', done: false },
        { id: 2, meetingId: '1', task: 'Create Slack channel', owner: 'Priya', due: null, done: true }
      ],
      highlights: [{ id: 1, meetingId: '1', atMs: 8000, note: 'Price agreed', createdAt: '2026-12-04T10:01:00.000Z' }]
    };

    const md = meetingToMarkdown(full);
    expect(md).toContain('# Pilot Pricing Review');
    expect(md).toContain('## Summary');
    expect(md).toContain('Agreed on ₹15k flat pilot pricing.');
    expect(md).toContain('- Launch 2-week pilot with 5 customers');
    expect(md).toContain('- [ ] Draft one-pager — **Amit** _(due: Friday)_');
    expect(md).toContain('- [x] Create Slack channel — **Priya**');
    expect(md).toContain('**00:08**: Price agreed');
    expect(md).toContain('**Priya** `00:03`\nLet us finalize pricing.');
    expect(md).toContain('**Amit** `00:08`\nFlat 15k per month.');
  });
});
