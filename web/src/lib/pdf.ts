import { jsPDF } from 'jspdf';
import { speakerDisplayName } from './constants';
import { fmtClock, fmtDate, fmtDuration } from './time';
import type { MeetingFull } from './types';

export function downloadPdf(full: MeetingFull): void {
  const { meeting, segments, actionItems, highlights } = full;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const addHeading = (text: string, size = 13) => {
    ensureSpace(26);
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(30, 41, 59);
    doc.text(text, margin, y);
    y += size + 6;
  };

  const addWrapped = (text: string, size = 10, bold = false, indent = 0) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(text, maxWidth - indent) as string[];
    for (const line of lines) {
      ensureSpace(size + 5);
      doc.text(line, margin + indent, y);
      y += size + 4;
    }
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(meeting.title, maxWidth) as string[];
  for (const tl of titleLines) {
    ensureSpace(24);
    doc.text(tl, margin, y);
    y += 22;
  }

  addWrapped(
    `${fmtDate(meeting.createdAt)}  |  Duration: ${fmtDuration(meeting.durationMs)}  |  Source: ${meeting.sourceMode}`,
    9
  );
  y += 4;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 10;

  addHeading('Summary');
  addWrapped(meeting.summary?.trim() || 'No summary generated.');

  addHeading('Decisions');
  if (meeting.decisions.length > 0) {
    for (const d of meeting.decisions) addWrapped(`• ${d}`, 10, false, 8);
  } else {
    addWrapped('No explicit decisions recorded.', 10, false, 8);
  }

  addHeading('Action Items');
  if (actionItems.length > 0) {
    for (const a of actionItems) {
      const box = a.done ? '[x]' : '[ ]';
      const due = a.due ? ` (due: ${a.due})` : '';
      addWrapped(`${box} ${a.task} — ${a.owner}${due}`, 10, false, 8);
    }
  } else {
    addWrapped('No action items recorded.', 10, false, 8);
  }

  if (highlights.length > 0) {
    addHeading('Highlights');
    for (const h of highlights) {
      addWrapped(`★ ${fmtClock(h.atMs)}${h.note ? ` — ${h.note}` : ''}`, 10, false, 8);
    }
  }

  addHeading('Transcript');
  if (segments.length > 0) {
    for (const seg of segments) {
      const who = speakerDisplayName(seg.speaker, meeting.speakerNames, meeting.sourceMode);
      addWrapped(`${who} [${fmtClock(seg.startMs)}]`, 9, true);
      addWrapped(seg.text, 10, false, 8);
      y += 4;
    }
  } else {
    addWrapped('No transcript recorded.');
  }

  const safeName =
    meeting.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'vinxa-notes';
  doc.save(`${safeName}.pdf`);
}
