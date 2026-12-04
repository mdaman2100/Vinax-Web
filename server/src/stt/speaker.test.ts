import { describe, expect, it } from 'vitest';
import { labelForSpeaker, mergeUtterance } from './speaker.js';

describe('labelForSpeaker', () => {
  it('falls back to Speaker N when no custom name exists', () => {
    expect(labelForSpeaker(1, {})).toBe('Speaker 1');
    expect(labelForSpeaker(2, { '1': 'Priya' })).toBe('Speaker 2');
  });

  it('labels channel 1 as Speaker 1 (You) in mic_tab mode when unnamed', () => {
    expect(labelForSpeaker(1, {}, 'mic_tab')).toBe('Speaker 1 (You)');
    expect(labelForSpeaker(2, {}, 'mic_tab')).toBe('Speaker 2');
  });

  it('uses the custom name when present', () => {
    expect(labelForSpeaker(2, { '2': 'Amit' })).toBe('Amit');
    expect(labelForSpeaker(1, { '1': 'Priya' }, 'mic_tab')).toBe('Priya');
  });

  it('trims names and ignores blank ones', () => {
    expect(labelForSpeaker(1, { '1': '   ' })).toBe('Speaker 1');
    expect(labelForSpeaker(1, { '1': '  Priya  ' })).toBe('Priya');
  });
});

describe('mergeUtterance', () => {
  it('creates a new utterance when pending is null', () => {
    expect(mergeUtterance(null, 'hello', 100, 200)).toEqual({
      text: 'hello',
      startMs: 100,
      endMs: 200
    });
  });

  it('appends text and expands the time window', () => {
    const merged = mergeUtterance({ text: 'hello', startMs: 100, endMs: 200 }, 'world', 250, 400);
    expect(merged).toEqual({ text: 'hello world', startMs: 100, endMs: 400 });
  });

  it('keeps the earliest start when chunks overlap', () => {
    const merged = mergeUtterance({ text: 'a', startMs: 500, endMs: 600 }, 'b', 400, 550);
    expect(merged.startMs).toBe(400);
    expect(merged.endMs).toBe(600);
  });
});
