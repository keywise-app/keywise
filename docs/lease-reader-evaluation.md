# Lease reader comparison and release gate

Production remains `claude-sonnet-4-6`. No provider/model switch is automatic.
OpenAI testing is deferred pending separately authorized credential setup.

## Serverless PDF acceptance

A signed-in production trial on 2026-12-01 reproduced a saved-lease read failure
before the provider request. Runtime errors identified `DOMMatrix is not defined`
while importing PDF.js through `pdf-parse`. The local benchmark had the native
dependencies installed, so its success did not prove the deployed validator worked.

Next's deployment tracing now explicitly includes PDF.js's runtime worker and
native canvas support for both lease and receipt extraction. The original parser
is retained, including support for signed PDFs that restrict editing but open
without a password. Ownership, size, page limits and quota checks are unchanged.

`node test/pdf-runtime.cjs` exercises real PDFs, the page limit, unreadable and
password-protected documents, and quota ordering without a provider. After a
production build, `node test/pdf-runtime.cjs --trace` also copies only Next's
extraction-route deployment assets to a temporary isolated directory and runs
PDF parsing through the same ESM entry point there. Signed-in production
acceptance must still be repeated after deployment; a successful local test is
not that acceptance.

Run `npm run benchmark:lease -- --pdf /private/lease.pdf --expected /private/expected.json`
for a dry run. Add `--live` to explicitly send the document to Anthropic. The
standard comparison makes at most two requests: current Sonnet and Haiku 5.5.
Use `--models` to choose from the allowlist and `--max-calls` to cap request count.
The cap limits requests, not a guaranteed dollar amount. Optional `--out` writes
an owner-readable new report; it refuses to overwrite an existing file. Neither
raw responses nor expected/actual tenant details appear in the report. For a
necessary private diagnostic, `--private-out /private/new-result.json` writes
normalized field values separately with owner-only permissions; never commit or
share that file. Existing output paths are rejected before any paid request.

`npm run benchmark:lease -- --health --live` makes a one-output-token probe with
no customer document. A successful probe verifies request access at that instant,
not document extraction quality, a remaining credit balance or future availability.
Credit/configuration errors stop subsequent model calls for the same account.
No scheduler, automatic recharge or outbound tenant message is configured.

Expected JSON is authored after visual review, kept outside git, and includes:

```json
{
  "fields": {
    "tenant_name": {"names": ["Alex Example", "Morgan Example"]},
    "property": {"contains": ["10", "Sample Road", "Unit A"]},
    "unit_number": "A",
    "rent": 2345.67,
    "deposit": 2345.67,
    "start_date": "2026-03-27",
    "end_date": "2027-03-26"
  },
  "critical": ["tenant_name", "property", "unit_number", "rent", "deposit", "start_date", "end_date"],
  "tenant_emails": ["alex@example.test", "morgan@example.test"]
}
```

Scores distinguish missing, conflicting and incorrect fields. Named tenants and
contact emails must match the complete expected sets, including no extra people.
Use `contains` only for reviewed address fragments; it does not prove a complete
address match. Do not mark a skipped/failed provider as a zero-accuracy model.

The production handler and evaluator share the request builder, prompt and
normalizer. Cost estimates use actual billed token categories, including cache
reads/writes and Haiku's 100,000-token price threshold. Missing usage, unsupported
models or ambiguous cache-write durations return unknown cost, not zero. Prices
were verified on 2026-11-29; refresh them before relying on later comparisons.
Production emits content-free structured request events with provider/model,
outcome, latency, token usage and estimated cost. These logs do not contain source
text, recipient details, lease amounts or credentials. Vercel log retention and
alerting must be configured independently; logging is not a proactive billing alert.

Before changing the production default, evaluate at least five visually reviewed
leases spanning completed forms, scans, multiple tenants, amendments and long
packets. Require all critical facts to pass on every approved case, inspect source
excerpts and unknown/conflict behavior, measure elapsed time and billable usage,
and repeat runs to check consistency. Preserve owner review regardless of score.

## Initial private-document result (2026-11-29)

One real completed 35-page lease was compared using the same request and reviewed
expected facts. No production tenancy records were created.

| Model | Core/contact checks after unit-label normalization | API elapsed time | Estimated request cost |
| --- | --- | --- | --- |
| Sonnet 4.6 | 10/10 | 79.119 s first run; 37.750 s repeat | $0.330132; $0.330627 repeat |
| Haiku 5.5 | 10/10 | 16.206 s | $0.0718345 |

Sonnet returned the correct unit as “Unit A” while the expected label was “A.”
The repeat response was inspected privately and re-scored after the deterministic
normalization fix; that re-score was not an additional provider request. Haiku's
125,719 input tokens place this request in its higher price tier. Cost comparisons
therefore use actual usage rather than assuming equal token counts or the lowest
advertised tier. This single case does not establish general model superiority
or justify switching the production default. Four more varied real cases and
repeated runs remain the rollout gate. Signed-in upload/review/save acceptance
also remains separate from the live provider comparison.
