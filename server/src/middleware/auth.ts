import type { NextFunction, Request, Response } from 'express';
import { SEED_OWNER_HASH, type MeetingRow } from '../db/types.js';
import { sha256Hex } from '../utils/crypto.js';
import { HttpError } from '../utils/http.js';

declare module 'express-serve-static-core' {
  interface Request {
    ownerHash?: string;
  }
}

/** Hash of the x-owner-token header. Owners are browser sessions (no accounts in hackathon scope). */
export function ownerHashFrom(req: Request): string | null {
  const token = req.header('x-owner-token');
  return token ? sha256Hex(token) : null;
}

export function requireOwner(req: Request, _res: Response, next: NextFunction): void {
  const hash = ownerHashFrom(req);
  if (!hash) {
    next(
      new HttpError(401, 'MISSING_OWNER_TOKEN', 'Send your owner token in the x-owner-token header.')
    );
    return;
  }
  req.ownerHash = hash;
  next();
}

/** 404 if the meeting does not exist, 403 if it belongs to another browser. */
export function assertOwns(meeting: MeetingRow | null, req: Request): MeetingRow {
  if (!meeting) throw new HttpError(404, 'MEETING_NOT_FOUND', 'Meeting not found.');
  if (meeting.ownerTokenHash !== req.ownerHash && meeting.ownerTokenHash !== SEED_OWNER_HASH) {
    throw new HttpError(403, 'NOT_YOUR_MEETING', 'This meeting belongs to a different browser session.');
  }
  return meeting;
}
