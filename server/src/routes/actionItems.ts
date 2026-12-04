import { Router } from 'express';
import { z } from 'zod';
import { getRepo } from '../db/index.js';
import { SEED_OWNER_HASH } from '../db/types.js';
import { requireOwner } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils/http.js';

export const actionItemsRouter = Router();

const patchBody = z.object({
  task: z.string().min(1).max(300).optional(),
  owner: z.string().min(1).max(80).optional(),
  due: z.string().max(80).nullable().optional(),
  done: z.boolean().optional()
});

actionItemsRouter.patch(
  '/action-items/:id',
  requireOwner,
  asyncHandler(async (req, res) => {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const body = patchBody.parse(req.body);
    const repo = await getRepo();
    const ownerHash = await repo.getActionItemOwnerHash(id);
    if (!ownerHash) throw new HttpError(404, 'NOT_FOUND', 'Action item not found.');
    if (ownerHash !== req.ownerHash && ownerHash !== SEED_OWNER_HASH) {
      throw new HttpError(403, 'NOT_YOUR_MEETING', 'This action item belongs to another session.');
    }
    const item = await repo.updateActionItem(id, body);
    res.json({ item });
  })
);
