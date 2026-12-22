# AI assistance record

- 21 December 2026 — V1 design, implementation and testing are recorded in [the original log](AI_USAGE.md).
- 22–23 December 2026 — Codex inspected the checkout, created the isolated audit harness, documented defects and ran Windows, MongoDB, browser and load tests. Earlier sandbox loopback restrictions required reruns with local access.
- 23 December 2026 — Codex implemented V2 source changes, tests and release documents from the supplied attachment and U03/U04. A real Gemini gemini-3.5-flash-lite diagnostic found a scorecard sentence in the intent field. The new classifier receives IDs and a question. Live commentary, top-scorer routing and friendly moderation then passed. A separate synthetic insult was rejected. Gemini selected the final 7/10, seven-run first over and rate 3.23 from the synthetic innings. No key or raw provider error is retained here.
- Groq and OpenRouter transport coverage, fallback, provider outages, mail, voice input and push sends relied on test doubles. Real Redis 8.0.5 ran in temporary Ubuntu WSL with persistence disabled. Browser tests used Chromium. The participant still needs to review the implementation and verify public integrations and contest eligibility personally.

Runtime AI assistance is limited to selecting commentary phrases, routing questions, moderating chat, and ordering verified highlights. AI never writes a numerical match claim directly.
