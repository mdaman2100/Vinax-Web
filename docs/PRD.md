# Vinxa Live Web — One-Page Product Requirements Document (PRD)

**Track:** Track 01 — Vinxa Web (*"Open a tab. Start talking."*)  
**Event:** Escape Velocity 2.0 by Velloe / EVOCS (4 December 2026)

## 1. Persona & Job-to-Be-Done
- **Target User:** Priya, a team lead on 4–5 back-to-back calls a day across Google Meet, Zoom, and in-room huddles.
- **Job-to-Be-Done:** *"When a meeting starts, let me open a browser tab, confirm consent, capture both my mic and the call audio, see live transcripts while people talk, and share clean decisions and action items before my next call starts."*

## 2. Problem
- Manual note-taking steals focus from the conversation and misses key decisions.
- Action items lack explicit owners and deadlines.
- Meeting bots that join video calls feel intrusive and slow down quick ad-hoc syncs.
- Past decisions are buried across unsearchable docs and chat threads.

## 3. Must-Have Scope (In Scope)
1. **Zero-install browser capture** on desktop Chrome and Edge (`Microphone`, `Tab audio`, and stereo `Mic + Tab`).
2. **Privacy & Trust:** Mandatory consent confirmation modal before `getUserMedia`/`getDisplayMedia` is called, always-visible sticky recording bar + document title timer, `beforeunload` guard, zero raw audio persistence by default, and one-click hard delete.
3. **Live Transcription (< 2 s lag):** AudioWorklet 16 kHz PCM16 streaming over WebSocket to Deepgram (`nova-2`), interim + final lines, colour-coded speaker labels (stereo channel separation for `Mic + Tab`, diarization for single-source), `mm:ss` timestamps, editable speaker names, auto-reconnect with 10 s audio buffer, and live latency badge.
4. **Post-Meeting Understanding:** Auto-generated title, 3–6 sentence summary, decisions, owned action items (`task`, `owner`, `due`), topics, map-reduce support for long transcripts (> 12k tokens), inline editing, and retry on LLM failure.
5. **Search, Share, Export:** Full-text + trigram search across titles, summaries, actions, and transcripts; revocable read-only share links (`/share/[slug]`, `noindex`); Markdown (`.md`) and multi-page PDF (`.pdf`) export.
6. **Stretch Shipped:** Live moment highlights (`H` shortcut), Ask Past Meetings (`/ask` with timestamped citations), multi-language capture & summary output language, and signed enterprise webhooks (Azure DevOps / Jira / Slack).

## 4. Explicit Non-Goals (What We Are NOT Building)
- User login/signup/OAuth accounts (replaced by per-browser `ownerToken` + revocable share slugs).
- Joining video calls as a bot participant.
- Video recording or long-term raw audio storage (`STORE_AUDIO=false` by default).
- Native iOS/Android/Desktop apps (covered by Tracks 02–04).
- Real-time multi-user collaborative editing on notes.

## 5. Success Measures
| Metric | Target |
| :--- | :--- |
| Live transcript lag | < 2,000 ms (rolling latency badge visible in UI) |
| Speaker attribution accuracy | ≥ 90% in 2-speaker `Mic + Tab` stereo mode |
| Time-to-notes after clicking Stop | < 30 seconds |
| End-to-end offline resilience | Full recording, notes, search, export, and share work under `DEMO_MODE=true` + `DB_DRIVER=sqlite` |
