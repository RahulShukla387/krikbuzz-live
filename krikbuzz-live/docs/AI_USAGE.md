# AI assistance and verification

| When | Assistance | Validation and limits |
| --- | --- | --- |
| 21 Dec 2026 | ChatGPT/Codex interpreted the six dashboard images and compared them with public rules. | Endpoint and payload names were taken from the assigned brief. The dashboard and public rules give different submission deadlines. |
| 21 Dec 2026 | ChatGPT/Codex drafted the V1 React UI, Express routes, MongoDB storage, simulator, WebSocket recovery, provider adapters, documentation and automated cases. | See [test report](TEST-REPORT.md). The entrant still needs to review and adapt the code, make their own engineering decisions and document any further AI help. |
| 21 Dec 2026 | ChatGPT/Codex diagnosed local MongoDB startup and dependency problems. | The local environment could not start an initial MongoDB 8 binary. A 7.0.50 single-member replica set ran and passed restart tests. The driver and helper were upgraded, followed by a clean npm audit and rerun. |

## Runtime models

The adapter can call Gemini, Groq or OpenRouter. The model may compose a line using a ball-specific vocabulary, categorize a match question, screen a chat message or order three innings facts. A validator checks its output. The provider is never given a database connection or authority to alter scores, roles, sequences or predictions.

## Record further work

For each real change, add the date, tool and model if known, purpose, your edits, verification steps and any remaining limitation. Include the first actual successful provider smoke test with the provider name and observed behaviour. Omit the key and confidential data. Do not record unperformed work or backdate commits.
