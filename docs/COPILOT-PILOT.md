# Copilot frontend pilot

The new header assistant is shown only after the authenticated backend reports pilot availability. It is intentionally absent from platform administration and demo mode. Chat context is bounded and held in memory, not persisted in browser storage. The panel resets on identity or organisation change; unconfirmed plans expire after five minutes. All mutations require backend-issued confirmation, and email delivery is not represented as completed merely because queued.

Backend candidate: de9dba8026f412b6d992e6910b6a9784f56c39f7. The existing production backend release pin is deliberately unchanged until an authorised backend merge publishes its immutable image. Before release, synchronize generated OpenAPI/types, source-release metadata and BACKEND_REF/BACKEND_IMAGE, and move the temporary candidate transport to the generated API client. Verify live integration with synthetic data. Do not merge or deploy this draft without the matching backend release and complete CI.

Initial scope is a session-local assistant, not durable conversation history or offline AI. Normal attendance and workforce interfaces continue to operate when the provider is unavailable.
