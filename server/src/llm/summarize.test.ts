import { describe, expect, it } from 'vitest';
import { buildFallbackNotes } from './summarize.js';
import { loadSample } from '../stt/mock.js';

describe('buildFallbackNotes', () => {
  it('returns matching sample notes when mock STT transcript is present', () => {
    const sample = loadSample();
    const notes = buildFallbackNotes(
      'Untitled meeting',
      [{ id: 1, meetingId: 'm1', speaker: '1', text: sample.lines[0].text, startMs: 0, endMs: 2000 }],
      {},
      'mic'
    );
    expect(notes.title).toBe(sample.notes.title);
    expect(notes.action_items.length).toBeGreaterThan(0);
  });

  it('extracts decisions and action items from real custom transcripts', () => {
    const notes = buildFallbackNotes(
      'Untitled meeting',
      [
        {
          id: 1,
          meetingId: 'm2',
          speaker: '1',
          text: 'We agreed to ship the release on Friday.',
          startMs: 0,
          endMs: 2500
        },
        {
          id: 2,
          meetingId: 'm2',
          speaker: '2',
          text: 'I will draft the release notes tonight.',
          startMs: 3000,
          endMs: 5500
        }
      ],
      { '1': 'Priya', '2': 'Amit' },
      'mic_tab'
    );
    expect(notes.title).toContain('Priya');
    expect(notes.decisions).toContain('We agreed to ship the release on Friday.');
    expect(notes.action_items[0]).toEqual({
      task: 'I will draft the release notes tonight.',
      owner: 'Amit',
      owner_email: null,
      due: null
    });
  });

  it('matches participant emails when roster is provided', () => {
    const notes = buildFallbackNotes(
      'Untitled meeting',
      [
        {
          id: 1,
          meetingId: 'm3',
          speaker: '1',
          text: 'I will prepare the customer onboarding deck.',
          startMs: 0,
          endMs: 2500
        }
      ],
      { '1': 'Priya Sharma' },
      'mic',
      [{ name: 'Priya Sharma', email: 'priya@company.com' }]
    );
    expect(notes.action_items[0]?.owner_email).toBe('priya@company.com');
  });
});
