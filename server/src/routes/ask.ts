import { Router } from 'express';
import { z } from 'zod';
import { getRepo } from '../db/index.js';
import type { AskCitation, SegmentRow } from '../db/types.js';
import { useMockLlm } from '../env.js';
import { llmJson } from '../llm/llm.js';
import { ASK_SYSTEM, askUserPrompt } from '../llm/prompts.js';
import { requireOwner } from '../middleware/auth.js';
import { asyncHandler } from '../utils/http.js';
import { fmtClock } from '../utils/time.js';

export const askRouter = Router();

const askBody = z.object({
  question: z.string().min(3).max(500)
});

const askResponseSchema = z.object({
  answer: z.string().min(1),
  used: z.array(z.number().int()).default([])
});

function toCitations(segments: Array<SegmentRow & { meetingTitle: string }>): AskCitation[] {
  return segments.map((s) => ({
    meetingId: s.meetingId,
    title: s.meetingTitle,
    atMs: s.startMs,
    segmentId: s.id,
    snippet: s.text.slice(0, 180)
  }));
}

askRouter.post(
  '/ask',
  requireOwner,
  asyncHandler(async (req, res) => {
    const { question } = askBody.parse(req.body);
    const repo = await getRepo();
    const ownerHash = req.ownerHash!;

    const [segments, summaries] = await Promise.all([
      repo.topSegmentsForAsk(ownerHash, question, 12),
      repo.topSummariesForAsk(ownerHash, question, 3)
    ]);

    if (segments.length === 0 && summaries.length === 0) {
      res.json({
        answer:
          'I could not find anything in your saved meetings about that. Try different keywords or record a new meeting first.',
        citations: []
      });
      return;
    }

    if (useMockLlm()) {
      const top = segments[0];
      const parts: string[] = [];
      if (top) {
        parts.push(
          `In "${top.meetingTitle}" at ${fmtClock(top.startMs)}: "${top.text}" [1]`
        );
      }
      if (summaries[0]) {
        parts.push(`Summary from "${summaries[0].title}": ${summaries[0].summary}`);
      }
      res.json({
        answer: parts.join('\n\n'),
        citations: toCitations(segments.slice(0, 3))
      });
      return;
    }

    const summaryText = summaries
      .map((s) => `Meeting "${s.title}" summary: ${s.summary}`)
      .join('\n');
    const excerptText = segments
      .map(
        (s, idx) =>
          `[${idx + 1}] (${s.meetingTitle} @ ${fmtClock(s.startMs)}, speaker ${s.speaker}) ${s.text}`
      )
      .join('\n');

    const context = [summaryText, excerptText].filter(Boolean).join('\n\n');

    try {
      const parsed = await llmJson(ASK_SYSTEM, askUserPrompt(question, context), (v) =>
        askResponseSchema.parse(v)
      );
      const picked = parsed.used
        .map((n) => segments[n - 1])
        .filter((s): s is SegmentRow & { meetingTitle: string } => Boolean(s));
      res.json({
        answer: parsed.answer,
        citations: toCitations(picked.length > 0 ? picked : segments.slice(0, 3))
      });
    } catch {
      const top = segments[0];
      res.json({
        answer: top
          ? `LLM unavailable — showing top matching excerpt from "${top.meetingTitle}" at ${fmtClock(top.startMs)}: "${top.text}" [1]`
          : 'Here are the most relevant meeting excerpts matching your question.',
        citations: toCitations(segments.slice(0, 5))
      });
    }
  })
);
