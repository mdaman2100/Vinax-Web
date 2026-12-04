# Vinxa Live Web — Architecture

## End-to-End Flow

```mermaid
flowchart LR
  subgraph Browser["Browser (Chrome / Edge — Next.js 14)"]
    UI["Consent Modal + Recording UI"]
    CAP["Mic / Tab Streams"]
    AW["AudioWorklet (/pcm-worklet.js)<br/>16 kHz Int16 PCM"]
    UI -->|confirmed| CAP --> AW
  end

  subgraph Server["Node.js Realtime Server (Express + ws)"]
    WS["/ws/record WebSocket"]
    REST["REST API (/api/*)"]
    STT["STT Adapter<br/>(Deepgram nova-2 / Mock)"]
    LLM["LLM Wrapper<br/>(OpenAI / Anthropic / Mock)"]
    WS -->|PCM bytes| STT
    STT -->|interim & final JSON| WS
    WS -->|on stop| LLM
  end

  subgraph ThirdParty["External Providers"]
    DG["Deepgram Streaming API"]
    AI["OpenAI-compatible / Anthropic API"]
    WH["Enterprise Webhook<br/>(Azure DevOps / Jira / Slack)"]
  end

  subgraph Storage["Database (Repository Interface)"]
    PG["PostgreSQL (pg + tsvector + pg_trgm)"]
    SQ["SQLite Fallback (better-sqlite3 + FTS5)"]
  end

  AW -->|Binary frames| WS
  WS -->|Live events| UI
  UI -->|HTTPS + x-owner-token| REST
  STT <-->|WSS| DG
  LLM <-->|HTTPS JSON| AI
  REST -->|Signed HMAC POST| WH
  WS --> Storage
  REST --> Storage
```

## Module Separation
- **`web/`** — Next.js 14 App Router UI, AudioWorklet capture, WebSocket reconnect buffer, Markdown/PDF client exporters.
- **`server/src/stt/`** — Speech-to-text streaming layer (`deepgram.ts`, `mock.ts`, `speaker.ts`).
- **`server/src/llm/`** — Provider-agnostic LLM JSON wrapper (`llm.ts` for OpenAI-compatible & Anthropic), prompt templates (`prompts.ts`), and map-reduce summarizer (`summarize.ts`).
- **`server/src/db/`** — Unified `Repository` interface backed by PostgreSQL (`postgres.ts`) or SQLite FTS5 (`sqlite.ts`).
- **`server/src/ws/` & `server/src/routes/`** — Real-time WebSocket stream handler and validated REST API endpoints (`zod`, `helmet`, rate limiting, per-browser `ownerToken`).

## Third-Party Data Flow
1. **Deepgram (`wss://api.deepgram.com/v1/listen`):** Receives 16 kHz PCM16 audio frames in real time when `DEEPGRAM_API_KEY` is configured and `DEMO_MODE=false`.
2. **LLM Provider (OpenAI or Anthropic):** Receives only the finalized text transcript (with speaker names and timestamps) after recording stops, or retrieved transcript excerpts during `/api/ask`.
3. **Database (Postgres or local SQLite):** Stores meeting metadata, transcript segments, action items, highlights, and share slugs. Raw audio is **not** persisted.
