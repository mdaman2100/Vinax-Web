import { describe, expect, it } from 'vitest';
import {
  buildFts5Query,
  buildLikePattern,
  buildPostgresQuery,
  sanitizeSearchQuery
} from './query.js';

describe('sanitizeSearchQuery', () => {
  it('strips full-text operators and LIKE wildcards', () => {
    expect(sanitizeSearchQuery('pricing & (launch)! "plan"* 50%_off')).toBe(
      'pricing launch plan 50 off'
    );
  });

  it('collapses whitespace and trims', () => {
    expect(sanitizeSearchQuery('  what   did   we   decide  ')).toBe('what did we decide');
  });

  it('keeps Hinglish and unicode words intact', () => {
    expect(sanitizeSearchQuery('pricing kya decide hua?')).toBe('pricing kya decide hua?');
  });
});

describe('buildPostgresQuery', () => {
  it('returns sanitized text for plainto_tsquery', () => {
    expect(buildPostgresQuery('what did we decide on pricing?')).toBe(
      'what did we decide on pricing?'
    );
  });

  it('returns empty string for operator-only input', () => {
    expect(buildPostgresQuery('&|!')).toBe('');
  });
});

describe('buildLikePattern', () => {
  it('wraps the sanitized query in percent wildcards', () => {
    expect(buildLikePattern('pricing plan')).toBe('%pricing plan%');
  });

  it('falls back to a match-everything pattern for empty queries', () => {
    expect(buildLikePattern('   ')).toBe('%');
  });
});

describe('buildFts5Query', () => {
  it('quotes each token as a prefix query joined with OR', () => {
    expect(buildFts5Query('decide pricing')).toBe('"decide"* OR "pricing"*');
  });

  it('caps the number of tokens to avoid pathological queries', () => {
    const q = buildFts5Query('a b c d e f g h i j k l m n o p');
    expect(q.split(' OR ').length).toBeLessThanOrEqual(12);
  });

  it('returns empty string when nothing survives sanitization', () => {
    expect(buildFts5Query('&|!')).toBe('');
  });
});
