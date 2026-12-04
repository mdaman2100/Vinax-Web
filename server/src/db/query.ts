/**
 * Pure search-query builders used by both DB drivers.
 * Kept free of I/O so they are trivially unit-testable.
 */

export function sanitizeSearchQuery(q: string): string {
  return q
    .replace(/[*()&|!:"'{}[\]<>=~^\\/%_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPostgresQuery(q: string): string {
  return sanitizeSearchQuery(q);
}

export function buildLikePattern(q: string): string {
  const s = sanitizeSearchQuery(q);
  return s.length > 0 ? `%${s}%` : '%';
}

export function buildFts5Query(q: string): string {
  const tokens = sanitizeSearchQuery(q)
    .split(' ')
    .filter((t) => t.length > 0)
    .slice(0, 12);
  return tokens.map((t) => `"${t}"*`).join(' OR ');
}

export function escapeHtmlKeepMark(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/&lt;mark&gt;/g, '<mark>')
    .replace(/&lt;\/mark&gt;/g, '</mark>');
}
