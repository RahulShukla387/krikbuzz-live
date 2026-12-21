# Round 2 review and rehearsal

## Contest checks

The [India AI Open rules](https://acciojob.com/aiopen/rules) allow AI assistance, require solo work within the competition window and explain the review of repository history. The supplied submission form asks for a fresh public GitHub repository created after 21 December, 12 AM IST, commits across five days, a working public URL, and a three-line description. The public rules and screenshots do not prescribe a GitHub repository name or a particular internal folder layout. The recommended name is `krikbuzz-live`.

The dashboard explicitly names `README.md`, `ARCHITECTURE.md` and `.env.example`. Preserve their spelling, all specified routes and packet names, and the match ID `demo`. Avoid placing all files one extra folder down in GitHub.

The supplied dashboard lists Sunday 27 December 2026 at 11:59 PM IST. The [public rules](https://acciojob.com/aiopen/rules) list 26 December at 11:59 PM IST. The [homepage](https://acciojob.com/aiopen) describes the round as 21–27 December. Aim to finish by the earlier time and verify the discrepancy with AccioJob. The live URL must stay working through 31 January 2027. Links lock on submission.

## A practical five-day review

| Day | Work you should actually do and understand |
| --- | --- |
| 21 Dec | Create a fresh public repository after the brief unlocks. Review the code before committing. Start the app and run tests. Explain wide, no-ball and wicket handling. |
| 22 Dec | Rehearse two-fan predictions, concurrent submissions, chat and reconnect. Make and test your own fixes. |
| 23 Dec | Verify the real provider. Inspect refusals and moderation. Record actual model behaviour and cost limits. |
| 24 Dec | Deploy privately configured services. Check fresh incognito access, HTTPS, WebSocket upgrade, restarts and public load results. |
| 25 Dec | Test on a real phone, verify push and voice if supported, review accessibility and update the documentation using your measurements. |
| 26 Dec | Leave time for fixes and the one-attempt walkthrough. Review all links before submission. |

Commits should represent actual work. Do not manufacture or backdate history. This AI-assisted V1 is a starting point. Only make the ownership and understanding declaration when it is true for you.

## Rehearse these demonstrations

1. **Reconnect.** Open the match and record the latest sequence. In Chromium DevTools, switch the Network panel offline, wait for several balls, then reconnect. In the WebSocket messages, verify contiguous ball sequences. Explain the high-water mark and why a second database read prevents a race.
2. **Prediction lock.** Use two separate fan accounts and predict the same over. Try changing a submitted pick. Show the unique index, the shared write with the simulator, and the scoreboard after a completed over. A wide can lock a window before the legal-ball count moves.
3. **Grounding.** Ask about the top scorer. Compare the answer and its delivery number with the scorecard. Ask for wind speed. Show how a generated numeric answer never reaches the browser. Distinguish template commentary from an AI update carrying the same sequence.
4. **Failure handling.** Explain that the score is committed and broadcast first. A configured but inaccessible moderator holds back chat. Without AI credentials, the demonstration uses local rules only. Describe how you would monitor quotas.
5. **Scale.** Explain network fan-out, payload size, memory per connection, event-loop load, Redis and storage. Give the measured public test numbers only after running it. Do not extrapolate the local test to 100,000 users.
6. **What changed.** Be prepared to trace a personally reviewed change through a test, a Git diff and the visible result. Describe how AI helped and what you verified.

## Before clicking Submit

- [ ] Solo eligibility, correct track, fresh repository and honest commit history checked.
- [ ] No private keys, database credentials, real admin password or private settings in the repository or its history.
- [ ] The public URL works without signing in to a hosting platform. Health returns the exact JSON and `demo` advances continuously.
- [ ] Live AI commentary, grounded Q&A, moderation and unsupported questions checked with a valid key.
- [ ] Public-link 50-client test and reconnect recorded. Hosting availability and database capacity checked.
- [ ] Both links and the three-line description accurately reflect what works. Include what was built, how it works and what you would improve.
- [ ] Setup, demo login, status, AI usage log, architecture diagram and design trade-offs are current.
- [ ] Ready to explain every submitted line in the camera and microphone walkthrough.
