import { speakerDisplayName } from './constants';
import { fmtClock, fmtDate, fmtDuration } from './time';
import type { MeetingFull } from './types';

export function meetingToMarkdown(full: MeetingFull): string {
  const { meeting, segments, actionItems, highlights } = full;

  const lines: string[] = [
    `# ${meeting.title}`,
    '',
    `- **Date:** ${fmtDate(meeting.createdAt)}`,
    `- **Duration:** ${fmtDuration(meeting.durationMs)}`,
    `- **Source:** ${meeting.sourceMode}`,
    `- **Language:** ${meeting.language}`,
    ''
  ];

  lines.push('## Summary', '', meeting.summary?.trim() || '_No summary available._', '');

  lines.push('## Decisions', '');
  if (meeting.decisions.length > 0) {
    for (const d of meeting.decisions) lines.push(`- ${d}`);
  } else {
    lines.push('_No explicit decisions recorded._');
  }
  lines.push('');

  lines.push('## Action Items', '');
  if (actionItems.length > 0) {
    for (const item of actionItems) {
      const check = item.done ? 'x' : ' ';
      const duePart = item.due ? ` _(due: ${item.due})_` : '';
      lines.push(`- [${check}] ${item.task} — **${item.owner}**${duePart}`);
    }
  } else {
    lines.push('_No action items recorded._');
  }
  lines.push('');

  if (highlights.length > 0) {
    lines.push('## Highlights', '');
    for (const h of highlights) {
      lines.push(`- **${fmtClock(h.atMs)}**${h.note ? `: ${h.note}` : ''}`);
    }
    lines.push('');
  }

  lines.push('## Transcript', '');
  if (segments.length > 0) {
    for (const seg of segments) {
      const who = speakerDisplayName(seg.speaker, meeting.speakerNames, meeting.sourceMode);
      lines.push(`**${who}** \`${fmtClock(seg.startMs)}\``);
      lines.push(seg.text);
      lines.push('');
    }
  } else {
    lines.push('_No transcript lines recorded._', '');
  }

  return lines.join('\n');
}

export function downloadMarkdown(full: MeetingFull): void {
  const md = meetingToMarkdown(full);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName =
    full.meeting.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'vinxa-notes';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.md`;
  a.click();
  URL.revokeObjectURL(url);
}
