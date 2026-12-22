# V2 security notes

## Boundaries

Signup trims names, normalizes email, strips extra fields and rejects control characters and angle brackets in names. Passwords use a configurable minimum (default 15), local common-password blocklist, and a 72-byte UTF-8 cap. Legacy accounts still use bcrypt cost 10. See the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) for bcrypt limitations. This short local list cannot identify every compromised password.

Signup returns a usable token before verification to preserve evaluator compatibility. An account without a completed challenge has no ownership proof. Configure Resend with RESEND_API_KEY and EMAIL_FROM. Profile sends a six-digit single-use challenge valid for ten minutes. Mongo stores an HMAC, never the clear code. Five attempts per ten minutes, one resend per minute, six daily sends per user and ten hourly per IP bound misuse. No DNS provider allowlist. Duplicate signup still returns 409 for compatibility and can reveal membership.

HS256 tokens last 12 hours. Each protected request looks up the current role and session version. Logout everywhere invalidates older versions. Forget this tab just clears browser storage. Password rotation or admin retirement changes the session version. Do not share the development demo account publicly. An administrator must be configured consistently across processes. Use HTTPS. XSS could expose session storage, so keep React text rendering, Helmet and strict input validation.

The API has a 12 KB JSON limit. Shared Mongo windows enforce IP and normalized-account limits with progressive failed-login delays. Never trust arbitrary forwarded addresses. Browser upgrades require a matching origin host. Native clients may omit Origin. Public history is streamed with per-IP limits. Socket and replay concurrency are bounded. Use ingress limits and monitoring for large-scale abuse. Redis requires trusted network access. Push endpoints use an HTTPS host allowlist and per-subscription sequence claims. Claim-before-send favors preventing duplicates over retrying an ambiguous failure.

AI secrets stay server-side. Users' questions and chat may be forwarded to selected providers. Secrets must stay out of user inputs and logs. A configured moderator fails closed. Offline rules are less complete. Separate external billing limits are important even with application budgets. CLI checks bypass application budgets. The mobile PWA caches public data, never API responses or bearer tokens.

## Review limits

The npm advisory check reported zero findings. A limited signature scan of both accessible Git revisions and current paths found no matches for the tested key and credential patterns. No assurance of full historical coverage or independent penetration testing. Rotate immediately if secret material is later discovered. No history rewrite performed. Protect Windows .local and .env with account ACLs and maintain encrypted backups. Before public use verify real mail delivery, TLS, proxy trust, rate limiting and subscription ownership across shared devices.
