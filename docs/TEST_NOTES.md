# Vinxa Live Web — Test Notes & QA Checklist

## 1. Latency & Accuracy Test Log Template

| Test Case | Condition (Accent / Crosstalk / Noise) | Source Mode | Observed Lag (ms) | Transcription / Attribution Errors | Fix Applied |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Clean 2-person conversation | Clear English, quiet room | `mic_tab` | _e.g. 640 ms_ | _None (ch0/ch1 separated)_ | — |
| Indian English + Hinglish | Mixed Hindi/English terms | `mic` (`multi`) | _TBD_ | _TBD_ | Use `'simple'` FTS config + `language=multi` |
| Crosstalk / overlapping speech | Two people talking simultaneously | `mic_tab` | _TBD_ | _TBD_ | Dedicated stereo channels (`multichannel=true`) |
| Background fan / cafe noise | Steady background noise | `mic` | _TBD_ | _TBD_ | `noiseSuppression: true` + `echoCancellation: true` |
| Venue Wi-Fi drop (5s offline) | Disconnect & reconnect mid-call | `mic` | _TBD_ | _TBD_ | 10 s client PCM buffer + exponential backoff |

## 2. Manual QA Checklist (Release Gate)

- [ ] **Consent Gate:** Clicking Start Recording opens the consent modal; Start button stays disabled until checkbox is checked; no browser mic/tab permission prompt appears before confirming.
- [ ] **Sticky Indicator:** Pulsing red dot + timer remain visible when switching between `/record`, `/notes`, `/ask`, and `/settings`, and tab title shows `🔴 Recording mm:ss`.
- [ ] **Mic Only (Chrome & Edge):** Live interim + final transcript updates in under 2 seconds.
- [ ] **Tab Audio Only (Chrome & Edge):** Sharing a tab without "Also share tab audio" shows the clear error instructions; sharing with audio transcribes tab speech.
- [ ] **Mic + Tab Stereo:** Channel 0 renders as `Speaker 1 (You)` and Channel 1 renders as `Speaker 2`.
- [ ] **Tab Stop Sharing:** Clicking Chrome's native "Stop sharing" button handles teardown cleanly.
- [ ] **Pause / Resume & Highlights:** Pausing stops audio forwarding & freezes timer; pressing `H` creates a highlight marker.
- [ ] **Speaker Rename:** Renaming `Speaker 1` to `Priya` updates the live transcript and appears in the LLM summary prompt.
- [ ] **Stop & Notes Generation:** Stopping transitions to `Generating notes…`, redirects to `/notes/[id]`, and shows summary, decisions, and action items with owners.
- [ ] **Inline Editing & Retry:** Title, summary, decisions, and action items can be edited inline; failed LLM calls preserve the transcript and offer `Retry generating summary`.
- [ ] **Search:** `/notes` search matches titles, summaries, action items, and transcript lines with highlighted snippets; clicking a transcript hit scrolls to that line.
- [ ] **Share Link:** Creating a share link opens `/share/[slug]` read-only (`noindex`); disabling the link returns unavailable.
- [ ] **Export:** Both `.md` and `.pdf` download cleanly from `/notes/[id]` and `/share/[slug]`.
- [ ] **Hard Delete:** Confirming permanent delete removes the meeting, transcript, and share link; refreshing `/share/[slug]` returns unavailable.
- [ ] **Stretch Features:** `/ask` returns cited answers with timestamp links; Settings saves webhook URL & sends signed JSON payload.
- [ ] **Offline Demo Mode:** Running with `DEMO_MODE=true` and `DB_DRIVER=sqlite` works end-to-end with zero internet access.
