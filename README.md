# Vinxa Live Web — AI Meeting Notetaker

**Escape Velocity 2.0 Hackathon (Track 01: Vinxa Web — *"Open a tab. Start talking."*)**

Vinxa Live Web is a zero-install, browser-based AI meeting notetaker built as the meetings layer of **Vinxa by EVOCS**. Capture your microphone, a shared meeting tab (Google Meet / Zoom / Teams), or both in stereo on desktop Chrome & Edge, watch speaker-labelled transcripts stream live in under 2 seconds, and generate shareable summaries, decisions, and owned action items the moment the call ends.

---

## Features

- **3 Capture Modes:** Microphone only, Browser Tab Audio only, and **Mic + Tab Stereo** (2-channel 16 kHz PCM16 via `AudioWorklet` — no `MediaRecorder`).
- **Privacy & Consent First:** Blocking consent modal before any device access, sticky red recording bar across every route, `🔴 Recording` tab title, `beforeunload` protection, zero raw audio saved (`STORE_AUDIO=false`), and one-click transactional hard delete.
- **Live Streaming Transcript (< 2 s lag):** Deepgram `nova-2` streaming with interim results, colour-coded speaker labels, `mm:ss` timestamps, live RTT latency badge, auto-scroll with `"Jump to latest"`, and 10-second client audio buffer across WebSocket reconnects.
- **AI Meeting Intelligence:** Provider-agnostic LLM wrapper (OpenAI-compatible & Anthropic Claude) with strict Zod JSON validation, automatic retry, and map-reduce chunking for long calls.
- **Search, Share & Export:** Postgres (`tsvector 'simple'` + `pg_trgm`) and offline SQLite (`FTS5`) search with highlighted snippets, revocable read-only `/share/[slug]` links (`noindex`), and client-side Markdown (`.md`) + multi-page PDF (`.pdf`) exports.
- **Stretch Features Included:**
  - Live Moment Highlights (`H` shortcut) with click-to-jump markers
  - **Ask Past Meetings** (`/ask`) with cited meeting + timestamp links
  - **Multi-language** capture (English, Hindi, Hinglish/`multi`, Spanish, French, German) + selectable summary output language
  - **Enterprise Webhook** integration (signed with `x-vinxa-signature: sha256=...`) for Azure DevOps, Jira, or Slack, plus optional auto-send on meeting end
  - **Demo-Day Offline Resilience:** `DEMO_MODE=true` replays a 2-person pricing call word-by-word and generates mock notes with zero external API calls.

---

## Screenshots (Placeholders)

- `docs/screenshots/home-dashboard.png` — Landing dashboard & recent meetings
- `docs/screenshots/live-recording.png` — Live transcript with latency badge & speaker rename
- `docs/screenshots/meeting-notes.png` — Summary, decisions, action items & export controls
- `docs/screenshots/ask-ai.png` — Cross-meeting Q&A with timestamp citations

---

## Project Structure

```
vinxa-live/ (repo root)
├── package.json            # Root scripts (setup, dev, db:migrate, db:seed, test, build)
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
│       ├── db/             # Repository interface, Postgres + SQLite FTS5 drivers
│       ├── stt/            # Deepgram live streaming + offline Mock transcriber
│       ├── llm/            # OpenAI + Anthropic JSON wrapper, prompts, map-reduce
│       ├── ws/             # /ws/record WebSocket audio + control handler
│       ├── routes/         # REST endpoints (/meetings, /share, /ask, /webhook, /health)
│       ├── middleware/     # ownerToken auth, rate limiter, error handler
│       └── utils/          # crypto, time, http helpers
└── web/                    # Next.js 14 App Router + Tailwind CSS frontend
    ├── public/pcm-worklet.js
    └── src/
        ├── app/            # /, /record, /notes, /notes/[id], /share/[slug], /ask, /settings
        ├── components/     # Accessible dialogs, toasts, recording bar, notes UI
        ├── hooks/          # useRecorder, useTranscriptSocket, useRecordingState
        └── lib/            # API client, AudioWorklet capture, Markdown & PDF exporters
```

---

## Prerequisites

- **Node.js** `>= 18.17` (tested on Node 24)
- **Desktop Chrome or Edge** (for `getDisplayMedia` tab audio capture)
- Optional for production DB: **PostgreSQL** (Supabase, Neon, or local Postgres). For zero-setup or offline demos, `DB_DRIVER=sqlite` works out of the box.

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
- **Fastest local / offline demo:** keep `DB_DRIVER=sqlite` and set `DEMO_MODE=true` (or leave API keys blank — missing keys automatically activate the offline mock transcriber/summarizer).
- **Live AI mode:** add your `DEEPGRAM_API_KEY` and `OPENAI_API_KEY` (or set `LLM_PROVIDER=anthropic` + `ANTHROPIC_API_KEY`).
- **Postgres mode:** set `DB_DRIVER=postgres` and `DATABASE_URL=postgres://...`.

### 3. Migrate and seed sample meetings
```bash
npm run db:migrate
npm run db:seed
```
This inserts 3 realistic sample meetings (including `Vinxa Pilot Pricing Discussion` with public share slug `vinxa-demo-1`).

### 4. Run development servers
```bash
npm run dev
```
- Web app: `http://localhost:3000`
- Realtime API + WebSocket: `http://localhost:4000`

### 5. Run unit tests & production build
```bash
npm test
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
| `DEEPGRAM_API_KEY` | — | Deepgram live streaming API key |
| `LLM_PROVIDER` | `openai` | `openai` (any OpenAI-compatible endpoint) or `anthropic` |
| `OPENAI_API_KEY` | — | OpenAI / compatible API key |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` | Custom base URL (OpenAI, Groq, Azure, etc.) |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model name |
| `ANTHROPIC_API_KEY` | — | Anthropic API key |
| `ANTHROPIC_MODEL` | `claude-3-5-haiku-20241022` | Anthropic model name |
| `DEMO_MODE` | `false` | `true` forces offline mock STT + mock LLM |
| `DEMO_SPEED` | `1` | Replay speed multiplier for mock STT |
| `STORE_AUDIO` | `false` | Keep `false` to never persist raw audio |
| `WEBHOOK_SECRET` | `change-me-in-production` | HMAC-SHA256 signing secret for webhook POSTs |

### `web/.env.local`
| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Backend REST base URL |
| `NEXT_PUBLIC_WS_URL` | `ws://localhost:4000` | Backend WebSocket base URL |

---

## How to Get Keys
- **Deepgram:** Sign up at [console.deepgram.com](https://console.deepgram.com) (free starter credits) → Create API Key → paste into `DEEPGRAM_API_KEY`.
- **OpenAI / Gemini / Groq:** Generate an API key from your provider and set `OPENAI_API_KEY` (and `OPENAI_BASE_URL` if using Groq/OpenAI-compatible endpoints) or `ANTHROPIC_API_KEY` with `LLM_PROVIDER=anthropic`.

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

**Mapping to Azure DevOps Work Items (via Logic App / Power Automate / relay):**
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

## Deployment & Demo Tunneling
- **Frontend (`web/`):** Deploy on **Vercel** (root directory `web`). Set `NEXT_PUBLIC_API_URL` (`https://...`) and `NEXT_PUBLIC_WS_URL` (`wss://...`).
- **Backend (`server/`):** Deploy on **Railway, Render, or Fly.io** — WebSockets require a persistent Node server (serverless functions cannot hold `/ws/record` connections).
- **Local Demo Tunnel (ngrok / cloudflared):**
  ```bash
  cloudflared tunnel --url http://localhost:4000
  # Update web/.env.local NEXT_PUBLIC_API_URL=https://... and NEXT_PUBLIC_WS_URL=wss://...
  ```

---

## 5-Minute Stage Demo Script (Exact Click Path)
1. **Home (`/`)**: Show *"Open a tab. Start talking."* and click **Start recording**.
2. **Recorder (`/record`)**: Select **Mic + Tab (Stereo)** (or Microphone), click **Start recording** → Consent modal blocks capture until checkbox is ticked → tick & confirm.
3. **Live Capture**: Point out the **sticky red top bar** (`● Recording 00:08`), tab title, **live latency badge (`ms`)**, colour-coded speakers, and rename `Speaker 1` → `Priya` inline. Press **`H`** to highlight a key decision.
4. **Stop & Generate**: Click **Stop & generate notes** → `"Generating notes…"` → lands on `/notes/[id]` showing summary, decisions, and action items with owners.
5. **Share & Export**: Click **Create share link** → open `/share/[slug]` in a new tab (read-only view). Click **Export .md** and **Export .pdf**.
6. **Search & Ask AI**: Go to `/notes`, search `pricing`, click the highlighted transcript snippet to jump straight to that line. Open `/ask` and click *"What did we decide on pricing?"* to show cited answers.
7. **Hard Delete**: Return to `/notes/[id]`, click **Delete permanently** → confirm → show toast and refresh the share URL to prove it is immediately invalid.

---

## Troubleshooting
- **"No tab audio was shared"**: In Chrome/Edge's screen picker, switch to the **Chrome Tab / Edge Tab** tab (not Entire Screen) and tick **"Also share tab audio"**.
- **Microphone permission blocked**: Check the lock/site-settings icon in the address bar and allow Microphone.
- **HTTPS requirement**: Browser `getUserMedia` / `getDisplayMedia` require `https://` or `http://localhost` (not `http://192.168.x.x`).
- **CORS / WebSocket errors**: Ensure `WEB_ORIGIN` in `server/.env` matches your exact frontend origin (`http://localhost:3000`).

---

## Permanent Deletion Verification
`DELETE /api/meetings/:id` calls `Repository.deleteMeeting(id)` inside an atomic transaction:
- **PostgreSQL (`server/src/db/postgres.ts`):** `BEGIN` → deletes `highlights`, `action_items`, `segments`, and `meetings` → `COMMIT`.
- **SQLite (`server/src/db/sqlite.ts`):** `db.transaction` → deletes `highlights`, `action_items`, `segments_fts`, `segments`, and `meetings`.
- If `STORE_AUDIO=true`, `data/audio/<id>` is recursively removed; by default (`STORE_AUDIO=false`) no audio is ever written to disk.
