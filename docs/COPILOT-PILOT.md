# Copilot frontend pilot

The floating Ask Nthawi Copilot launcher is visible in the bottom-right corner of authenticated ordinary workspaces and the workspace selection screen. Opening it checks backend pilot availability. Authorised accounts can chat; other accounts see a clear access explanation, and network errors offer a retry. The backend remains the authority for every AI request. It is absent from platform administration and demo mode. Conversation is memory-only and resets on identity or organisation change. Only prior user messages are forwarded as conversation context; backend lookup results are not automatically returned to the model. Confirmations expire after five minutes. All mutations require explicit confirmation, and queued emails are not represented as delivered.

Backend release: d72c637974e70a47639924db8ebc1955221c8fa6, image ghcr.io/techpact-team/nthawibackend-api@sha256:cd63d9bbf16a86a0b49b5b884c78f0c23e6ca7558d5c6e3c76d9949ffd5b4e2c. Generated contract snapshots and the shared typed API transport match this release exactly. The backend publication was verified in run 49630887493. Non-release CI builds the pinned source; main release CI verifies the exact immutable image. Copilot remains disabled by default. Complete frontend verification and coordinate production configuration before enabling the pilot.

Browser tests use controlled Copilot responses without spending API credits. Backend integration tests exercise the actual transactions with a mocked provider. A live Groq tool-call test using an isolated database and Mailpit is required before enabling the pilot. Use synthetic data until privacy review is complete.

## Web proxy verification

The ordinary web application's explicit API route allowlist must include only `copilot/status`, `copilot/message`, `copilot/confirm`, and `copilot/cancel`. The backend enforces session authentication and the configured pilot access policy. CI checks the real same-origin proxy with authenticated and unauthenticated requests, with AI disabled and without provider credits. An unknown Copilot route remains blocked. The separate mocked UI test does not replace this proxy regression check.

## Floating launcher

The launcher is independent of the header and stays within the viewport on desktop and mobile. In the employee area it sits above the fixed bottom navigation. It never grants access merely by being visible. The browser tests check the floating position, visible text, unavailable/retry behavior and the real disabled-account response. No provider request is made before the server reports that the account is authorised.

## Self-hosted analytics cleanup

Do not mount Vercel Web Analytics in the self-hosted application root. The VPS does not serve Vercel's analytics script, and authenticated Nthawi pages should not initiate unconfigured third-party telemetry. The browser regression verifies that the standalone sign-in page does not request `/_vercel/insights/`.

## Chat interface

Desktop uses an inset, independently scrolling Copilot panel; small screens use a safe-area-aware full-height view. Suggested prompts populate the composer for review instead of sending immediately. Enter sends; Shift+Enter inserts a line break. The visible new-conversation control clears in-memory text only, and cannot reset a pending confirmation. Action previews, role checks, offline handling and server-enforced confirmation requirements remain unchanged. The published backend pin supports explicit all-user pilot mode; contract files are byte-identical to the earlier release. Synthetic-data guidance remains visible throughout the conversation.

Rate-limit notices distinguish temporary shared minute limits, daily limits, oversized messages and upstream Groq throttling when supported by the backend. Older backends receive a generic temporary-throttling message. The UI never retries a rejected request automatically.
