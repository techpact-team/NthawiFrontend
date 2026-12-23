# Nthawi marketing analytics

The homepage and pricing page use GA4 and Microsoft Clarity only on the HTTPS production domains. No account is required to decline. The settings button below the footer reopens the choice. Global Privacy Control disables analytics. Preview builds on other hosts, invitation URLs, account pages, offline screens, employee pages and workspaces do not load these tags.

Keep the separate Next.js root layouts. A client-side transition that keeps a recording script alive can expose the next screen. The security policy only permits analytics collection on the two marketing routes. Advertising storage and personalization are disabled. The preference expires after 180 days. The preference saved for tab synchronization never grants consent on its own.

## Check the release

1. Open a fresh browser profile with extensions off. Start at `https://nthawi.tech/?utm_source=producthunt&utm_medium=referral&utm_campaign=launch`. Use only non-personal campaign labels.
2. Before a choice, and after **Decline all**, check that no Google Analytics or Clarity requests appear in the browser network panel.
3. Under **Cookie settings**, choose **Google Analytics only**. Confirm a visit in GA4 Realtime. Keep GA4 enhanced measurement for browser history enabled so navigation to pricing is counted once.
4. Choose **Allow both**, play the tour, view pricing and select a trial link. Check the Clarity dashboard and GA4 Realtime. Use GA4 Traffic acquisition to compare session source and medium.
5. Check that registration opens a new document with no tracking scripts. Return to the public site and decline again to verify withdrawal.

| Event | Meaning |
| --- | --- |
| `page_view` | GA4 page view on the public site |
| `view_pricing` | Pricing section enters view or the dedicated pricing page opens |
| `tour_play` | Visitor starts or resumes the public tour |
| `trial_click` | Visitor selects a registration link |
| `sign_up` | Email activation succeeds (optional server integration) |
| `workplace_created` | A workplace is successfully created via the workplaces API (optional server integration) |

A trial click does not confirm registration. No first-attendance event is inferred from individual check-ins. The attendance API has no organisation-wide first-use flag.

## Optional GA4 server events

The public tags need no server secret. To enable the two confirmed outcomes, create a Measurement Protocol API secret for this web stream in GA4. Pass it to **the web frontend container only** as `NTHAWI_GA4_API_SECRET` through the production secret store. For Compose, declare the variable in the web service environment and recreate that container. Never commit its value, put it in a public variable, or pass it as a build argument.

With server events enabled, the marketing page obtains the GA client and session IDs after opt-in, using secure host-only cookies for 30 days and 30 minutes respectively. Attribution depends on the same browser still having consent and a valid client ID. The Next.js proxy sends fixed event names with these identifiers after successful responses. It does not send account details, organisation names, URLs, credentials or attendance data. Activation on another device can be missed. Use Nthawi's own records for authoritative counts.

Run `pnpm build`, then `pnpm exec playwright test -c playwright.live.config.ts tests/marketing-analytics.spec.ts` for the isolated browser and event tests. They intercept outbound requests and use a local production build.
