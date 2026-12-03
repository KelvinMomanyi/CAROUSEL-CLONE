# Merchant onboarding

The Section library starts with a four-step guide: choose a layout and page,
connect content in Shopify, confirm saving, then open and check the storefront.
Carousel Slider is the recommended free starting point. Merchants can postpone
the guide and resume it later. Progress is saved per authenticated store.

Editor links are generated on the server after saving progress. Opening an
editor records a handoff only. Content, saving, and a working section require
explicit merchant confirmation. Draft preview confirmation does not claim that
the section is published. Changing layout, page type, or theme clears subsequent
checklist steps. The library's Add to theme buttons use the same tracked handoff.

The database migration adds OnboardingProgress, OnboardingEvent, anonymous daily
OnboardingCohortSummary totals, and a surface
column on CarouselEvent. Deploy migrations before the new server starts (the
existing npm prestart hook runs db:deploy). Generate Prisma Client with npm run
setup during deployment. Release the theme extension to enable classification of
new storefront impressions; old trackers send unknown and cannot count as live.

Milestones are deduplicated per installation and event type. Reinstalling after
a recorded uninstall creates a new installation ID and resets the guide while
retaining the preceding event history. Shopify shop/redact removes both tables'
records for that store. Before deletion, anonymous daily milestone totals are
archived without store domains, installation IDs, theme IDs, layouts, or individual
timestamps. This prevents deleted stores disappearing from the uninstall report.
No visitor identifiers or form input URLs are stored in
the onboarding events.

Run the private, read-only report against the app's database:

```sh
npm run onboarding:report -- --days=30
npm run onboarding:report -- --days=30 --json
```

It reports the captured install cohort by UTC calendar day, each setup milestone, and uninstalls
before/after setup with exclusive elapsed-time buckets. There is no public
cross-store analytics endpoint. Historical installs and steps that were never
captured cannot be reconstructed. Existing stores that first open the guide
after this release get saved progress, but are not inferred to be new installs.
Repeated authentication does not reset a store's checklist or installation date.

A first observed storefront impression is separate from checklist completion.
The existing consent-gated tracker classifies a published theme as live, skips
the theme editor, and classifies draft previews separately. Impressions require
traffic, consent, and a supported tracker, so their absence does not mean setup
failed. These signals support investigating drop-off; they do not prove why a
merchant uninstalled. Compare install cohorts over time and combine the report
with error logs and merchant feedback.

## Verification

The automated suite covers step prerequisites, persistence through the service
adapter, store isolation, retries, reinstalls, preview URL restrictions, Shopify
redirect responses, consent-aware impression classification, cohort reporting,
and anonymous archival during shop deletion. Run `npm run test:onboarding` for
the focused suite and the existing preview, scaling, token, and extension-budget
tests for regressions.

Local Chrome checks used the actual SetupGuide component and Shopify's rendered
Polaris buttons with a fixture server. They exercised all four steps, refresh,
postponing/resuming, changing the theme/page, mobile overflow, and failed saves.
The fixture does not authenticate against Shopify or run PostgreSQL migrations.
The authenticated Shopify editor/save flow and the migration must be verified
after deployment. Shopify's separate UI validator could not resolve its Preact
JSX types for this React app; the app's build, lint, and type checks passed.
