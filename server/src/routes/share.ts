import { Router } from 'express';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { getRepo } from '../db/index.js';
import { toPublicFull } from '../db/types.js';
import { allowedOrigins } from '../env.js';
import { assertOwns, requireOwner } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils/http.js';

export const shareRouter = Router();

const UUID = z.string().uuid();

shareRouter.post(
  '/meetings/:id/share',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = UUID.parse(req.params.id);
    const repo = await getRepo();
    const meeting = await repo.getMeeting(id);
    assertOwns(meeting, req);
    if (meeting!.status === 'recording') {
      throw new HttpError(409, 'STILL_RECORDING', 'Finish recording before sharing.');
    }

    const slug = meeting!.shareSlug ?? nanoid(10);
    await repo.setShareSlug(id, slug);
    const base = allowedOrigins[0] ?? 'http://localhost:3000';
    res.json({ slug, url: `${base}/share/${slug}` });
  })
);

shareRouter.delete(
  '/meetings/:id/share',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = UUID.parse(req.params.id);
    const repo = await getRepo();
    const meeting = await repo.getMeeting(id);
    assertOwns(meeting, req);
    await repo.setShareSlug(id, null);
    res.json({ revoked: true });
  })
);

shareRouter.get(
  '/share/:slug',
  asyncHandler(async (req, res) => {
    const slug = z.string().min(4).max(64).parse(req.params.slug);
    const repo = await getRepo();
    const meeting = await repo.getMeetingBySlug(slug);
    if (!meeting) {
      throw new HttpError(404, 'NOT_SHARED', 'This share link does not exist or was revoked.');
    }
    const full = await repo.getMeetingFull(meeting.id);
    res.json(toPublicFull(full!));
  })
);
