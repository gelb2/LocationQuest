# Starting Seoul after setting up a Cloudflare account and assessing free operation

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/SEOUL-CLOUDFLARE-READINESS-20261210.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-10 · [LocationQuest PRD](../PRD.en.md) · [Seoul plan](SEOUL-PLAN-20261207.en.md) · [Seoul reassessment](SEOUL-REVIEW-20261210.en.md)

Original user questions: "Reassess whether work on Seoul can start as soon as I create a Cloudflare account, and include the costs." · "I don't want to pay for Cloudflare when nobody is using it, so check whether we can run it for free for a while, like we can on Vercel." Photo records, photo verification, and on-site checks are out of scope ([Task G](PAUSE-TODO-PLAN-20261207.en.md#g-remove-photo-records-and-photo-verification)).

1. **Work can start before the account is created.** Removing hardcoded city settings, reading NDJSON, managing memory for dense tiles, and obtaining Seoul's public source data are independent of Cloudflare. The account is needed when uploading the first region's map to R2. The user needs to do two things: create a Cloudflare account and sign in to V-World to download the data.
2. **Keep map data on the free tier.** R2's free tier includes 10 GB-months of storage, 1 million Class A and 10 million Class B operations per month, and 0 in download transfer fees. The combined Seoul and Gwangju maps are estimated at up to about 1.2GB, which fits within the free tier. Activating the R2 subscription requires a payment method even when usage stays within the free limits. Cloudflare automatically charges that payment method for overages (corrected after cross-checking). [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Getting started with R2](https://developers.cloudflare.com/r2/get-started/#before-you-begin) · [Billing policy](https://developers.cloudflare.com/billing/understand/billing-policy/#approved-payment-methods)
3. **The app server cannot run on the free Workers plan.** The free plan allows 10ms of CPU time per request. Requests that exceed this limit fail with error 1102, with no overage charge. In this app, login password verification takes 83ms of CPU time, and server requests average 136ms. Exceeding 100,000 requests per day triggers error 1027. Hosting the app on Workers requires the paid plan at $5 per month. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Technical review of hosting costs](HOSTING-COST-REVIEW-20261207.en.md)
4. **The DB can move to Neon's free plan.** The production DB is 17.4MB (5.5MiB for app tables), which fits within the free storage limit. It currently uses the Launch plan. [Gwangju data measurements](GWANGJU-DATA-TRAFFIC-20261207.en.md)
5. **The only fully free setup is Vercel Hobby + R2 + Neon on their free tiers, and Hobby is limited to personal, non-commercial use.** As soon as the app earns ad revenue, it needs the paid Workers plan at $5 or Vercel Pro at $20. Hobby rejects deployments with jobs scheduled more than once per day, so the current hourly job must run once per day. The $20 monthly Vercel Pro base fee still applies while the app is paused (the plan is shared with other projects on the same team). [Vercel fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines) · [Hobby plan](https://vercel.com/docs/plans/hobby)

## Monthly cost by setup (with no users)

| Setup | App | Maps | DB | Monthly cost | Conditions |
| --- | --- | --- | --- | ---: | --- |
| Fully free | Vercel Hobby | R2 free | Neon free | $0 | Personal, non-commercial use, with the scheduled job running once per day |
| Lowest-cost commercial setup | Workers paid | R2 free | Neon free | $5 | Requires code changes to migrate to Workers (removing the photo features removes sharp, Blob, and photo downloads) |
| Current | Vercel Pro | Vercel | Neon Launch | From $20 | Adding Seoul would hit Vercel Pro's 1GB deployment size limit |

## Domains

The public R2 address `r2.dev` is for development and returns 429 when request volume is high. Public production use requires a domain connected to Cloudflare. Use `r2.dev` and `workers.dev` for testing. [R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/)

## Conflicts found during cross-checking (Codex and Gemini, 2026-12-10)

Requirements: Move the maps off Vercel · Keep the Vercel and Neon plans and settings as they are · Keep costs at or below the current level · Prevent anyone from viewing the content when the app is paused. We asked both models the same question independently and used the official documentation to resolve disagreements.

| Option | Conflict | Evidence |
| --- | --- | --- |
| R2 | There is no built-in address for public production use. `r2.dev` is for development and returns 429 when request volume is high. A production address requires a domain connected to Cloudflare, which adds a domain cost | [R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) |
| R2 | A payment method is required, and Cloudflare automatically charges for overages. R2 has no spending cutoff. At 300,000 users per month, reads cost about $28.8 per month | [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Spending limits](https://developers.cloudflare.com/billing/understand/usage-based-billing/#set-spending-limits) |
| Both R2 and Workers | The Cloudflare map URLs remain accessible when the Vercel project is paused. Access to those URLs must be disabled separately when pausing the project | [Pausing a Vercel project](https://vercel.com/docs/projects/managing-projects#pausing-a-project) |
| Both R2 and Workers | Changing the map URLs requires updating the app code (loader and CSP) and redeploying. Vercel blocks new deployments while the project is paused | [Vercel spend management · Pausing projects](https://vercel.com/docs/spend-management#pausing-projects) |
| Workers static assets | Adding Seoul while keeping the `.gz` copies takes the file count above 20,000 per version. Removing the copies brings the total for Gwangju and Seoul to about 11,000, within the limit (Gwangju measured 4,160 files excluding `.gz` copies) | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |
| Workers static assets | `*.workers.dev` is for personal and hobby projects. Cloudflare recommends a Route or Custom Domain for production. Browser Integrity Check applies to every request and cannot be turned off | [Routes and domains](https://developers.cloudflare.com/workers/configuration/routing/) · [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) |
| Workers static assets | The CDN terms do not specify whether the clause on large non-HTML files applies to static assets on the free Workers plan | [CDN service-specific terms](https://www.cloudflare.com/service-specific-terms-application-services/) |

Conclusion: For both options, the official documentation limits public use without a domain to development. Public production use incurs a domain cost. Development and testing can proceed at no cost.

## What we could not verify

Whether Cloudflare Registrar supports .kr and what it charges. This review covers the public documentation available on 2026-12-10.
