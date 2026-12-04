export interface SnippetToken {
  text: string;
  highlighted: boolean;
}

/**
 * Splits a search snippet containing server-emitted <mark>...</mark> tags into
 * safe plain-text tokens so we never use dangerouslySetInnerHTML.
 */
export function tokenizeSnippet(snippet: string): SnippetToken[] {
  const tokens: SnippetToken[] = [];
  const regex = /<mark>([\s\S]*?)<\/mark>/gi;
  let last = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(snippet)) !== null) {
    if (match.index > last) {
      tokens.push({ text: snippet.slice(last, match.index), highlighted: false });
    }
    tokens.push({ text: match[1], highlighted: true });
    last = match.index + match[0].length;
  }

  if (last < snippet.length) {
    tokens.push({ text: snippet.slice(last), highlighted: false });
  }
  return tokens;
}
