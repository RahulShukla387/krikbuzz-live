# Twenty-minute technical rehearsal

|Time|Show and explain|
|---|---|
|0–2|Open /api/health and /api/ready. Show demo discovery and two live browsers. A single Node application keeps the React, Express, native WS and Mongo delivery path understandable and transactional.|
|2–4|Register a fan. Show password feedback, optional email verification and logout. Explain bearer expiry, the server role lookup and session version. Use a fresh account for independent picks.|
|4–6|Trace one delivery from engine.js through database.js. Contrast legal balls and sequence, wides, no-ball free hits, strike, decimal rate and chase completion. Show the stored template before AI.|
|6–8|Disconnect a browser, advance the match, and reconnect. Explain exclusive since, high-water catch-up, duplicate suppression and metadata refresh. Show the cached timestamp offline.|
|8–10|Lock a prediction. Show exact, adjacent and missed scoring plus voided overs. Explain why a prediction writes the same match document and a compound unique key.|
|10–12|Send chat. Explain five submissions in ten seconds, Redis and Mongo windows, 422, 429 and 503. Demonstrate local and provider moderation using safe examples.|
|12–14|Run npm run check:ai privately. Ask about the previous innings and target. Explain the Gemini sentence-versus-ID bug, controlled language, daily budget, terminal extras and three highlights.|
|14–16|Show the G1 integration test and describe two hubs, renewable leases, fencing, leader shutdown, replay during Redis interruption and chat after recovery.|
|16–18|Show offline reload, notification preference and voice preview. Separate actual device demonstrations from mocked browser tests. Explain how a service worker update replaces the shell.|
|18–20|Open TEST_REPORT.md. Compare the 50-client gate with the burst limitation. At 100,000 fans discuss egress, state deltas, partitioned gateways, aggregation and prediction contention. State deployment gaps openly.|

## Likely questions

**Can a model invent the score?** The server chooses numbers from the scorecard. The provider can still choose a wrong supported intent for ambiguous wording.

**What happens when nobody watches?** The match advances and stores templates. The server skips scheduled external work. A remote presence lease can briefly outlive a failed worker.

**Can an expired leader write?** The delivery transaction verifies owner, fence and expiry using database time. Manual admin ticks are explicitly separate.

**What happens when Redis fails?** Local clients still receive direct events. The Mongo cursor poll repairs missed balls. Browser reconnect refreshes chat and standings. Some non-ball events may need a reconnect.

**How much AI was used?** Refer to AI_USAGE_LOG.md. Demonstrate understanding of each change and retain genuine review history. Confirm the official submission deadline and eligibility in the competition dashboard.
