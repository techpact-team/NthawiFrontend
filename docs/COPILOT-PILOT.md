# Copilot frontend pilot

The assistant is available in the authenticated header and workspace selection screen only when the backend reports pilot availability. It is absent from platform administration and demo mode. Conversation is memory-only and resets on identity or organisation change. Only prior user messages are forwarded as conversation context; backend lookup results are not automatically returned to the model. Confirmations expire after five minutes. All mutations require explicit confirmation, and queued emails are not represented as delivered.

Backend source candidate: 75264e8fae9f9435002340c614be7fef68d043d7. Generated contract snapshots and the shared typed API transport match this candidate. Non-release CI builds it directly from source. BACKEND_IMAGE is deliberately empty to prevent release until the matching backend main image has been published and its digest verified. Do not merge either PR or deploy without approval and passing verification.

Browser tests use controlled Copilot responses without spending API credits. Backend integration tests exercise the actual transactions with a mocked provider. A live Groq tool-call test using an isolated database and Mailpit is required before enabling the pilot. Use synthetic data until privacy review is complete.
