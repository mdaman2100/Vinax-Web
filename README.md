# Vinxa Live Web — AI Meeting Notetaker

**Escape Velocity 2.0 Hackathon (Track 01: Vinxa Web — *"Open a tab. Start talking."*)**

Vinxa Live Web is a zero-install, browser-based AI meeting notetaker built as the meetings layer of **Vinxa by EVOCS**. Capture your microphone, a shared meeting tab (Google Meet / Zoom / Teams), or both in stereo on desktop Chrome & Edge, see **named, colour-coded speakers** transcribe live in under 2 seconds, generate structured decisions & action items the moment the call ends, and automatically dispatch **individualized task emails** strictly to each assignee.

---

## Complete Feature Set

### 1. Audio Capture & Live Speaker-Labelled Transcription (< 2 s lag)
- **3 Capture Modes:** Microphone only (`getUserMedia`), Browser Tab Audio only (`getDisplayMedia` with immediate video-track disposal — **audio only, no screen/video recording**), and **Mic + Tab Stereo** (2-channel 16 kHz Int16 PCM via custom `AudioWorklet` `/pcm-worklet.js`, avoiding `MediaRecorder` blob lag).
- **Named Speaker Attribution (Always Shown):**
  - **Pre-Meeting Participant Roster (`ParticipantJoinModal`):** Enter participant names and emails before starting; names auto-map to `Speaker 1`, `Speaker 2`, etc. right from the first spoken word.
  - **Stereo Channel Separation (`Mic + Tab`):** Channel 0 maps to `Speaker 1 (You)` and Channel 1 maps to `Speaker 2` (`multichannel=true`).
  - **Automatic Diarization (`Mic` / `Tab`):** Deepgram `nova-2` (`diarize=true`) separates multiple speakers into `Speaker 1`, `Speaker 2`, etc.
  - **Inline Speaker Renaming (`SpeakerNamesEditor`):** Click any speaker chip during a live recording or afterward on `/notes/[id]` to rename speakers (e.g. `Speaker 1` → `Priya`); updates the entire transcript and LLM context immediately.
  - **Colour-Coded Speaker Badges & `mm:ss` Timestamps:** Every transcript line shows the speaker's badge, timestamp, and text, with lighter italic interim previews as people speak.
- **Live Streaming Controls & Telemetry:**
  - Live RTT **latency badge (`ms`)**, connection status badge (`connecting` / `live` / `reconnecting` / `paused`), and real-time RMS audio input level meter.
  - Auto-scroll transcript with a floating **"Jump to latest"** button when scrolling up.
  - **Pause / Resume** support, graceful browser **"Stop sharing"** (`ended`) handling, and **10-second client PCM ring buffer** across exponential-backoff WebSocket reconnects.

### 2. AI Meeting Intelligence & Individualized Task Emails
- **Provider-Agnostic LLM Wrapper:** Supports **Gemini** (via OpenAI-compatible endpoint), **OpenAI**, **Groq / Azure OpenAI**, and **Anthropic Claude** (`LLM_PROVIDER=openai|anthropic`) with strict Zod JSON validation, fence/prose stripping, retry-on-parse-failure, and **map-reduce chunking** for transcripts over ~12k tokens.
- **Structured Notes on Stop:** Generates meeting **Title**, **Executive Summary**, **Key Decisions**, **Owned Action Items** (`task`, `owner`, `due`, completion checkbox), and **Topic Tags**, all editable inline on `/notes/[id]`.
- **Individualized Task Email Dispatch (`Nodemailer`):** Matches action items to the registered participant roster and automatically emails each assignee **only their assigned task, deadline, and brief context** in a formatted HTML email (falls back gracefully to console mock email output when SMTP isn't configured).
- **Retry on Failure:** Transcripts are always saved before summarization; if manual retry is needed, click **Retry generating summary**.

### 3. Privacy, Consent & Trust (By Architecture)
- **Blocking Consent Modal:** `getUserMedia` / `getDisplayMedia` is never called until the user checks *"I confirm that all participants consent to being recorded and transcribed"* and clicks **Start recording**.
- **Always-Visible Sticky Recording Bar:** Pulsing red indicator + `Recording` / `Paused` status + live `mm:ss` timer + source badge visible across **every page** (`/` , `/record`, `/notes`, `/ask`, `/settings`), plus `🔴 Recording mm:ss` in the browser tab title and `beforeunload` close warning.
- **Zero Raw Audio Retention:** Audio streams in memory to speech-to-text and is **never persisted by default** (`STORE_AUDIO=false`).
- **One-Click Atomic Hard Delete:** `DELETE /api/meetings/:id` permanently deletes the meeting, transcript segments, FTS index entries, action items, and highlights in a transaction, immediately invalidating any share link.

### 4. Search, Sharing, Export & Stretch Capabilities
- **Full-Text + Fuzzy Search (`/notes`):** Debounced search across titles, summaries, action items, and transcripts (Postgres `'simple'` `tsvector` + `pg_trgm`, or SQLite `FTS5`), returning highlighted `<mark>` snippets that jump and scroll directly to the matching transcript line.
- **Revocable Read-Only Share Links (`/share/[slug]`):** Generates `nanoid(10)` unguessable public links with `<meta name="robots" content="noindex, nofollow">`, read-only UI, and owner **Copy link** / **Disable link** controls.
- **Markdown & Multi-Page PDF Export:** Download `.md` or formatted `.pdf` (`jspdf`) from both `/notes/[id]` and `/share/[slug]`.
- **Live Moment Highlights (`H` shortcut):** Bookmark timestamps with optional notes during a call and click highlights on `/notes/[id]` to jump straight to that moment.
- **Ask Past Meetings (`/ask`):** Natural-language Q&A across all saved transcripts and summaries with clickable `[1]`, `[2]` timestamped source citations.
- **Multi-Language Support:** Capture in English, Hindi, Hinglish (`multi`), Spanish, French, or German, with selectable summary output language.
- **Enterprise Webhooks (`/settings`):** Save a webhook URL (Azure DevOps, Jira, Slack, or custom EVOCS workflow), optionally auto-send on meeting end, and sign payloads with HMAC-SHA256 (`x-vinxa-signature`).
- **Automatic Demo-Day Failover & `.env` Hot-Reload:**
  - `DEMO_MODE=true` + `DB_DRIVER=sqlite` runs 100% offline with word-by-word mock replay.
  - Even with `DEMO_MODE=false`, if Deepgram or the LLM key fails (401/quota/offline), the server **automatically shifts to mock/fallback mode** with a non-blocking UI notice toast so live demos never crash.
  - Editing `server/.env` hot-reloads API keys automatically within ~1.5 seconds in local dev.
- **Accessible & Theme-Aware UI:** Native `<dialog>` modals, ARIA live toast region, skip-to-content link, IME-safe Enter handling, and OS-aware Light / Dark / System theming, plus a live `/api/health` status footer.

---

## Tech Stack Overview

| Layer | Technology | Why It Is Used |
| :--- | :--- | :--- |
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, `lucide-react` | App routing, SSR `noindex` metadata on share links, strict typing, OS-aware dark/light theme |
| **Audio Capture** | Web Audio API + `AudioWorklet` (`/pcm-worklet.js`) | Low-latency 16 kHz Int16 PCM chunks (~160 ms) + stereo `Mic` / `Tab` channel separation |
| **Backend & Realtime** | Node.js, Express, `ws` WebSocket | Full-duplex audio/control streaming while keeping all API keys server-side |
| **Speech-to-Text** | Deepgram Live Streaming (`nova-2`) + Offline Mock Failover | Sub-2s interim/final transcripts, speaker diarization, `multichannel`, Hinglish/multi-language |
| **LLM Intelligence** | OpenAI-compatible (Gemini / OpenAI / Groq) & Anthropic wrapper | Vendor-agnostic structured JSON notes, map-reduce for long meetings, `/ask` Q&A |
| **Database** | PostgreSQL (`pg` + `tsvector` + `pg_trgm`) & SQLite (`FTS5`) fallback | Atomic transactions + fast full-text/fuzzy search online or 100% offline |
| **Email & Export** | `nodemailer` (SMTP + console mock), `jspdf`, client Markdown | Individualized task emails to assignees + instant `.md` / `.pdf` downloads |
| **Security & Quality** | `zod`, `helmet`, `cors`, `nanoid`, `vitest`, `eslint` | Schema validation, per-browser `ownerToken`, HMAC webhooks, unit-tested core logic |

---

## Project Structure

```
d:\Vinax-Web\
├── package.json            # Root scripts (setup, dev, db:migrate, db:seed, test, lint, build)
├── README.md
├── docs/
│   ├── PRD.md              # One-page Product Requirements Document
│   ├── ARCHITECTURE.md     # Mermaid system & data-flow diagram
│   ├── PRIVACY.md          # Consent, retention & hard-delete specification
│   └── TEST_NOTES.md       # Latency/accuracy test log & QA checklist
├── server/                 # Node.js + Express + ws backend & AI modules
│   ├── schema.sql          # PostgreSQL schema (pg_trgm + tsvector 'simple')
│   ├── sample/             # sample-meeting.json for DEMO_MODE & seeding
│   ├── scripts/            # migrate.ts, seed.ts
│   └── src/
│       ├── db/             # Repository interface, Postgres + SQLite FTS5 drivers, query tests
│       ├── stt/            # Deepgram live streaming, auto-failover, Mock transcriber, speaker tests
│       ├── llm/            # Gemini/OpenAI/Anthropic wrapper, prompts, map-reduce, fallback & email dispatch
│       ├── ws/             # /ws/record WebSocket audio + control handler
│       ├── routes/         # REST endpoints (/meetings, /share, /action-items, /ask, /webhook, /health)
│       ├── middleware/     # ownerToken auth, rate limiter, error handler
│       └── utils/          # email (Nodemailer), crypto, time, http helpers
└── web/                    # Next.js 14 App Router + Tailwind CSS frontend
    ├── public/pcm-worklet.js
    └── src/
        ├── app/            # /, /record, /notes, /notes/[id], /share/[slug], /ask, /settings
        ├── components/     # ParticipantJoinModal, ConsentModal, RecordingBar, TranscriptView, SpeakerNamesEditor, Notes UI
        ├── hooks/          # useRecorder, useTranscriptSocket, useRecordingState, useDebounce
        └── lib/            # API client, AudioWorklet capture, Markdown & PDF exporters, safe snippet tokenizer
```

---

## Prerequisites

- **Node.js** `>= 18.17` (tested on Node 24; Node 22.5+ includes built-in `node:sqlite` FTS5 with zero native C++ build needed)
- **Desktop Chrome or Edge** (for `getDisplayMedia` tab audio capture)
- Optional for cloud DB: **PostgreSQL** (Supabase, Neon, or local Postgres). For zero-setup or offline demos, `DB_DRIVER=sqlite` works out of the box.

---

## Step-by-Step Local Setup

### 1. Install dependencies
```bash
npm run setup
```

### 2. Configure environment variables
```bash
cp server/.env.example server/.env
cp web/.env.example web/.env.local
```

Edit `server/.env`:
- **Live Deepgram + Gemini mode (recommended free/fast setup):**
  ```env
  DEEPGRAM_API_KEY=your_deepgram_secret
  LLM_PROVIDER=openai
  OPENAI_API_KEY=your_gemini_or_openai_key
  OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
  OPENAI_MODEL=gemini-3.5-flash-lite
  ```
- **Offline / Demo mode:** keep `DB_DRIVER=sqlite` and set `DEMO_MODE=true` (or leave API keys blank).
- **Postgres mode:** set `DB_DRIVER=postgres` and `DATABASE_URL=postgres://...`.

### 3. Migrate and seed sample meetings
```bash
npm run db:migrate
npm run db:seed
```
Inserts 3 sample meetings (including `Vinxa Pilot Pricing Discussion` with public share slug `vinxa-demo-1`).

### 4. Run development servers
```bash
npm run dev
```
- Web app: `http://localhost:3000`
- Realtime API + WebSocket: `http://localhost:4000`

### 5. Run unit tests, lint & production build
```bash
npm test
npm run lint
npm run build
```

---

## Environment Variables

### `server/.env`
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `4000` | HTTP + WebSocket port |
| `WEB_ORIGIN` | `http://localhost:3000` | Allowed CORS origin(s), comma-separated |
| `DB_DRIVER` | `sqlite` | `postgres` or `sqlite` (local FTS5 fallback) |
| `DATABASE_URL` | — | Postgres connection string (required if `DB_DRIVER=postgres`) |
| `SQLITE_PATH` | `./data/vinxa.db` | SQLite file path |
| `DEEPGRAM_API_KEY` | — | Deepgram live streaming API secret |
| `LLM_PROVIDER` | `openai` | `openai` (OpenAI / Gemini / Groq / Azure) or `anthropic` |
| `OPENAI_API_KEY` | — | OpenAI-compatible API key (works with Gemini keys too) |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Provider base URL |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model name (e.g. `gpt-4o-mini`, `gemini-3.5-flash-lite`) |
| `ANTHROPIC_API_KEY` | — | Anthropic API key |
| `ANTHROPIC_MODEL` | `claude-3-5-haiku-20241022` | Anthropic model name |
| `DEMO_MODE` | `false` | `true` forces offline mock STT + mock LLM |
| `DEMO_SPEED` | `1` | Replay speed multiplier for mock STT |
| `STORE_AUDIO` | `false` | Keep `false` to never persist raw audio |
| `WEBHOOK_SECRET` | `change-me-in-production` | HMAC-SHA256 signing secret for webhook POSTs |
| `SMTP_HOST` | — | Optional SMTP server host for real task emails (falls back to console mock if empty) |
| `SMTP_PORT` | `587` | SMTP port (`465` uses TLS) |
| `SMTP_USER` / `SMTP_PASS` | — | Optional SMTP login credentials |
| `SMTP_FROM` | `"Vinxa Live AI" <noreply@velloe.tech>` | Sender address for individualized task emails |

### `web/.env.local`
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Backend REST base URL |
| `NEXT_PUBLIC_WS_URL` | `ws://localhost:4000` | Backend WebSocket base URL |

---

## Enterprise Webhook Examples (Azure DevOps & Jira)

All webhook POSTs include `x-vinxa-signature: sha256=<hmac_hex>` computed over the raw JSON body with `WEBHOOK_SECRET`.

**Vinxa Outbound Payload:**
```json
{
  "event": "meeting.completed",
  "meeting": { "id": "...", "title": "Vinxa Pilot Pricing Discussion", "durationMs": 62000 },
  "summary": "...",
  "decisions": ["Launch a two-week pilot with five enterprise customers"],
  "action_items": [{ "task": "Draft the pilot pricing one-pager", "owner": "Amit", "due": "Thursday", "done": false }],
  "shareUrl": "http://localhost:3000/share/vinxa-demo-1"
}
```

**Mapping to Azure DevOps Work Items:**
```json
[
  { "op": "add", "path": "/fields/System.Title", "value": "Draft the pilot pricing one-pager" },
  { "op": "add", "path": "/fields/System.Description", "value": "Owner: Amit | Due: Thursday | From: Vinxa Pilot Pricing Discussion" }
]
```

**Mapping to Jira Issue Creation (`POST /rest/api/3/issue`):**
```json
{
  "fields": {
    "project": { "key": "VINXA" },
    "summary": "Draft the pilot pricing one-pager",
    "issuetype": { "name": "Task" },
    "description": {
      "type": "doc",
      "version": 1,
      "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Owner: Amit | Due: Thursday" }] }]
    }
  }
}
```

---

## 5-Minute Stage Demo Script (Exact Click Path)
1. **Home (`/`):** Show *"Open a tab. Start talking."* and the live `/api/health` status in the footer, then click **Start recording**.
2. **Recorder (`/record`):** Choose **Mic + Tab (Stereo)** (or Microphone), optionally pick spoken/output language, and click **Enter Participants & Start**.
3. **Roster + Consent:** Add two participants (e.g. `Priya` + email, `Amit` + email) → **Proceed to Consent** → show the consent modal blocking capture until checked → tick & click **Start recording**.
4. **Live Capture:** Point out the **sticky red top bar** (`● Recording mm:ss`), **live latency badge (`ms`)**, **named, colour-coded speaker badges** (`Priya`, `Amit`) on every line, rename a speaker inline if needed, and press **`H`** to highlight a key decision.
5. **Stop & Auto-Email:** Click **Stop & generate notes** → `"Generating notes…"` → lands on `/notes/[id]` showing summary, decisions, owned action items, and a toast confirming individualized task emails were dispatched (visible in server logs / SMTP inbox).
6. **Share, Export, Search & Ask AI:** Click **Create share link** → open `/share/[slug]` (read-only) and download `.md` / `.pdf`; search `pricing` on `/notes` and jump straight to the matching line; open `/ask` and ask *"What did we decide on pricing?"*.
7. **Hard Delete:** Click **Delete permanently** → confirm → refresh the share URL to prove it immediately returns unavailable.

---

## Troubleshooting
- **"No tab audio was shared"**: In Chrome/Edge's picker, switch to **Chrome Tab / Edge Tab** (not Entire Screen) and tick **"Also share tab audio"**.
- **Microphone permission blocked**: Click the site-info icon in the address bar and allow Microphone.
- **HTTPS requirement**: `getUserMedia` / `getDisplayMedia` require `https://` or `http://localhost`.
- **CORS / WebSocket errors**: Ensure `WEB_ORIGIN` in `server/.env` matches your exact frontend origin (`http://localhost:3000`).

---

## Permanent Deletion Verification
`DELETE /api/meetings/:id` runs `Repository.deleteMeeting(id)` inside an atomic transaction:
- **PostgreSQL (`server/src/db/postgres.ts`):** `BEGIN` → deletes `highlights`, `action_items`, `segments`, and `meetings` → `COMMIT`.
- **SQLite (`server/src/db/sqlite.ts`):** `BEGIN` → deletes `highlights`, `action_items`, `segments_fts`, `segments`, and `meetings` → `COMMIT`.
- If `STORE_AUDIO=true`, `data/audio/<id>` is recursively removed; by default (`STORE_AUDIO=false`) no raw audio is ever stored on disk.
