# Krikbuzz Live 2.0.0 release candidate

**CONDITIONALLY READY.** A supervised local demonstration is ready. Public submission still requires confirmed competition timing, hosting, HTTPS/WSS checks, provider capacity and a verified live link through 31 January 2027. No service was deployed or purchased. No automatic commit or push.

V1 had 65 independent failures. V2 corrected the decimal ties, scoped questions, dotted abuse and void-pick cases. All original mandatory checks passed locally. One 500-client same-process stretch test remains failed. Both separate-server bursts and the staggered run passed. See [test evidence](TEST_REPORT.md), [requirement and issue matrix](REQUIREMENTS_TRACEABILITY.md), [deployment](DEPLOYMENT.md), [security](SECURITY.md), [migration](../UPDATING.md) and [walkthrough](WALKTHROUGH.md).

The supplied three-second target conflicts with the U04 request for a 4.5-second default. Set SIM_INTERVAL_MS=2500 to meet the stricter cadence under nominal conditions. Provider limits mean genuine AI on every ball cannot be guaranteed. At 500 daily calls and 19,200 scheduled deliveries even continuous 4.5-second operation requires templates or a larger budget. Real viewers enable commentary. CLI checks and manual admin simulations are explicit exceptions. Provider outages, job expiry and idle intervals preserve factual templates. Confirm the evaluator accepts this behavior.

## Storage and delivery

The sample held 529 ball documents averaging 411 BSON bytes. Mongo reported 12,288 bytes of index allocation for that small collection. Initial allocation is not a stable per-document index rate. At 4.5 seconds, 40 days gives 768,000 balls or about 301 MiB of raw BSON. At 2.5 seconds, 1,382,400 balls require about 542 MiB before indexes and other data. Recheck actual compression and indexes on the target cluster. No ball retention purge was introduced.

The original Git tree had 58 tracked app paths and 502,760 bytes. The final working source set is 82 tracked or pending paths (about 616 KB including historical evidence). The old build measured 388,421 bytes and V2 measures 393,012 bytes. No dependency additions or removals. The outer untracked empty lockfile was removed after checking its contents. V1 audit results and meaningful tests remain available. The source ZIP excludes generated evidence tables, dependency directories, databases, secrets, logs, historical archives and build assets. Bundle size grew with account forms and profile functionality. Packaging uses scripts/release.ps1 and reports the uncompressed file sum and ZIP length. Exact final byte counts are reported alongside the release.

## Review commands

~~~powershell
Set-Location krikbuzz-live
git status --short
git diff --check
git diff
git add -p
git status --short
~~~

Review new untracked files individually. Stage only reviewed source, scripts, tests and documentation. After review, the owner may run git commit -m "Prepare Krikbuzz Live 2.0.0 release candidate". Never stage the working environment or private files. The scripts do not commit or push.
