# Vinxa Live Web — Privacy, Consent & Data Handling

## 1. Explicit Consent Before Capture
- Capture never starts silently. Clicking **Start recording** opens a blocking native modal dialog:
  > *"Everyone in this meeting must consent to being recorded and transcribed. Do you confirm?"*
- `navigator.mediaDevices.getUserMedia` and `getDisplayMedia` are **not** invoked until the user checks the confirmation box and clicks **Start recording**.

## 2. Always-Visible Recording Indicator
- While capture is active, a sticky red banner (`RecordingBar`) appears at the top of **every page** showing a pulsing red dot, status (`Recording` / `Paused`), live `mm:ss` timer, and source mode (`Mic` / `Tab audio` / `Mic + Tab`).
- The browser tab title updates to `🔴 Recording mm:ss — Vinxa Live`.
- Navigating away or closing the tab triggers the browser's `beforeunload` confirmation warning.

## 3. What Is Stored (and What Is Not)
- **Raw audio is NOT stored by default** (`STORE_AUDIO=false`). Audio frames are streamed in memory through the WebSocket to the speech-to-text service and immediately discarded.
- **Stored in database:** Meeting title, timestamps, duration, source mode, language, speaker display names, finalized transcript text segments, generated summary/decisions/action items, highlights, and an optional revocable `share_slug`.

## 4. Access Control & Sharing
- Every browser session generates a local random `ownerToken`. The server stores only its SHA-256 hash (`owner_token_hash`) and requires it on all owner endpoints (`GET/PATCH/DELETE /api/meetings/:id`, share creation/revocation, `/api/ask`, webhooks).
- Public share links (`/share/[slug]`) are unguessable `nanoid(10)` tokens, read-only, non-enumerable, and carry `<meta name="robots" content="noindex, nofollow">`. Owners can revoke a link at any time.

## 5. Third-Party Processors
- **Speech-to-Text:** Deepgram (when `DEEPGRAM_API_KEY` is set and `DEMO_MODE=false`).
- **Summarization / Q&A:** OpenAI-compatible API or Anthropic Claude (when API keys are set and `DEMO_MODE=false`).
- In `DEMO_MODE=true`, zero external network calls leave the server.

## 6. Permanent Hard Deletion
- Clicking **Delete permanently** opens a confirmation dialog explaining the action is irreversible.
- `DELETE /api/meetings/:id` runs a database transaction that hard-deletes the `highlights`, `action_items`, `segments`, `segments_fts` (in SQLite), and `meetings` rows, removes any temporary audio directory if `STORE_AUDIO=true`, and immediately invalidates the `share_slug`. Nothing remains.
