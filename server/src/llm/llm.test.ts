import { describe, expect, it } from 'vitest';
import { extractJson } from './llm.js';

describe('extractJson', () => {
  it('parses plain JSON objects', () => {
    expect(extractJson('{"a": 1}')).toEqual({ a: 1 });
  });

  it('strips ```json code fences', () => {
    const raw = '```json\n{"title": "Pricing", "decisions": []}\n```';
    expect(extractJson(raw)).toEqual({ title: 'Pricing', decisions: [] });
  });

  it('parses JSON embedded in surrounding prose', () => {
    const raw = 'Sure! Here are the notes:\n{"summary": "ok"}\nLet me know if you need more.';
    expect(extractJson(raw)).toEqual({ summary: 'ok' });
  });

  it('repairs trailing commas', () => {
    const raw = '{"a": [1, 2,], "b": "x",}';
    expect(extractJson(raw)).toEqual({ a: [1, 2], b: 'x' });
  });

  it('handles nested objects and arrays', () => {
    const raw = '{"action_items": [{"task": "draft", "owner": "Amit", "due": null}], "n": 2}';
    expect(extractJson(raw)).toEqual({
      action_items: [{ task: 'draft', owner: 'Amit', due: null }],
      n: 2
    });
  });

  it('throws when there is no JSON object at all', () => {
    expect(() => extractJson('no structured data here')).toThrow();
  });

  it('throws when braces are unbalanced', () => {
    expect(() => extractJson('{"a": 1')).toThrow();
  });
});
