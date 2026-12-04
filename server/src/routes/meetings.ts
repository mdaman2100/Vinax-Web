import { rm } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { getRepo } from '../db/index.js';
import { toPublicFull, toPublicMeeting } from '../db/types.js';
import { env } from '../env.js';
import { generateAndSaveNotes } from '../llm/summarize.js';
import { assertOwns, requireOwner } from '../middleware/auth.js';
import { sha256Hex } from '../utils/crypto.js';
import { asyncHandler, HttpError } from '../utils/http.js';

export const meetingsRouter = Router();

const UUID = z.string().uuid();

const createBody = z.object({
  title: z.string().max(120).optional(),
  language: z.string().min(2).max(16).default('en'),
  sourceMode: z.enum(['mic', 'tab', 'mic_tab']),
  ownerToken: z.string().min(16).max(120)
});

meetingsRouter.post(
  '/meetings',
  asyncHandler(async (req, res) => {
    const body = createBody.parse(req.body);
    const repo = await getRepo();
    const meeting = await repo.createMeeting({
      title: body.title,
      language: body.language,
      sourceMode: body.sourceMode,
      ownerTokenHash: sha256Hex(body.ownerToken)
    });
    res.status(201).json({ meeting: toPublicMeeting(meeting) });
  })
);

meetingsRouter.get(
  '/meetings',
  requireOwner,
  asyncHandler(async (req, res) => {
    const repo = await getRepo();
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    if (q.trim().length > 0) {
      const result = await repo.search(req.ownerHash!, q.trim());
      res.json({
        meetings: result.meetings.map(toPublicMeeting),
        matches: result.matches
      });
      return;
    }
    const meetings = await repo.listMeetings(req.ownerHash!);
    res.json({ meetings: meetings.map(toPublicMeeting), matches: [] });
  })
);

meetingsRouter.get(
  '/meetings/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = UUID.parse(req.params.id);
    const repo = await getRepo();
    const full = await repo.getMeetingFull(id);
    if (!full) throw new HttpError(404, 'MEETING_NOT_FOUND', 'Meeting not found.');
    assertOwns(full.meeting, req);
    res.json(toPublicFull(full));
  })
);

const patchBody = z.object({
  title: z.string().min(1).max(120).optional(),
  summary: z.string().max(8000).optional(),
  decisions: z.array(z.string().min(1).max(300)).max(20).optional(),
  topics: z.array(z.string().min(1).max(60)).max(12).optional(),
  speakerNames: z.record(z.string().regex(/^[0-9]{1,2}$/), z.string().min(1).max(40)).optional()
});

meetingsRouter.patch(
  '/meetings/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = UUID.parse(req.params.id);
    const body = patchBody.parse(req.body);
    const repo = await getRepo();
    const meeting = await repo.getMeeting(id);
    assertOwns(meeting, req);
    const updated = await repo.updateMeeting(id, body);
    res.json({ meeting: updated ? toPublicMeeting(updated) : null });
  })
);

meetingsRouter.delete(
  '/meetings/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = UUID.parse(req.params.id);
    const repo = await getRepo();
    const meeting = await repo.getMeeting(id);
    assertOwns(meeting, req);

    await repo.deleteMeeting(id);
    if (env.STORE_AUDIO === 'true') {
      await rm(path.join('data', 'audio', id), { recursive: true, force: true }).catch(() => {});
    }
    res.json({ deleted: true, id });
  })
);

meetingsRouter.post(
  '/meetings/:id/summarize',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = UUID.parse(req.params.id);
    const body = z
      .object({ outputLanguage: z.string().max(30).optional() })
      .parse(req.body ?? {});
    const repo = await getRepo();
    const meeting = await repo.getMeeting(id);
    assertOwns(meeting, req);
    if (meeting!.status === 'recording') {
      throw new HttpError(409, 'STILL_RECORDING', 'Stop the recording before generating notes.');
    }

    await repo.updateMeeting(id, { status: 'processing', llmError: null });
    void generateAndSaveNotes(repo, id, body.outputLanguage, () => {}).catch(() => {});
    res.status(202).json({ status: 'processing' });
  })
);

meetingsRouter.post(
  '/meetings/:id/highlights',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = UUID.parse(req.params.id);
    const body = z
      .object({
        atMs: z.number().int().min(0).max(1000 * 60 * 60 * 8),
        note: z.string().max(200).default('')
      })
      .parse(req.body);
    const repo = await getRepo();
    const meeting = await repo.getMeeting(id);
    assertOwns(meeting, req);
    const highlight = await repo.addHighlight(id, body.atMs, body.note);
    res.status(201).json({ highlight });
  })
);
