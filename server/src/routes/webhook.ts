import { Router } from 'express';
import { z } from 'zod';
import { getRepo } from '../db/index.js';
import { allowedOrigins, env } from '../env.js';
import { assertOwns, requireOwner } from '../middleware/auth.js';
import { hmacSha256Hex } from '../utils/crypto.js';
import { asyncHandler, HttpError } from '../utils/http.js';

export const webhookRouter = Router();

webhookRouter.post(
  '/meetings/:id/webhook',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = z
      .object({
        url: z
          .string()
          .url()
          .refine((u) => /^https?:\/\//i.test(u), 'Webhook URL must use http:// or https://')
      })
      .parse(req.body);

    const repo = await getRepo();
    const full = await repo.getMeetingFull(id);
    if (!full) throw new HttpError(404, 'MEETING_NOT_FOUND', 'Meeting not found.');
    assertOwns(full.meeting, req);

    const { meeting, actionItems } = full;
    if (meeting.status === 'recording') {
      throw new HttpError(409, 'STILL_RECORDING', 'Stop recording before sending webhook.');
    }

    const webBase = allowedOrigins[0] ?? 'http://localhost:3000';
    const payload = {
      event: 'meeting.completed',
      meeting: {
        id: meeting.id,
        title: meeting.title,
        createdAt: meeting.createdAt,
        durationMs: meeting.durationMs,
        sourceMode: meeting.sourceMode,
        language: meeting.language
      },
      summary: meeting.summary ?? '',
      decisions: meeting.decisions,
      topics: meeting.topics,
      action_items: actionItems.map((a) => ({
        task: a.task,
        owner: a.owner,
        due: a.due,
        done: a.done
      })),
      shareUrl: meeting.shareSlug ? `${webBase}/share/${meeting.shareSlug}` : null
    };

    const raw = JSON.stringify(payload);
    const signature = `sha256=${hmacSha256Hex(env.WEBHOOK_SECRET, raw)}`;

    try {
      const upstream = await fetch(body.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-vinxa-signature': signature,
          'user-agent': 'VinxaLive/2.0'
        },
        body: raw,
        signal: AbortSignal.timeout(8000)
      });
      res.json({ delivered: upstream.ok, status: upstream.status });
    } catch (err) {
      res.json({
        delivered: false,
        status: 0,
        error: err instanceof Error ? err.message : 'Webhook request failed'
      });
    }
  })
);
