# Keywise landlord workflow implementation

## Implemented source scope

The branch combines independent-landlord branding, connected property records, an attention queue and dated tasks with the following workflow changes:

- Authenticated tenant and owner APIs derive payment/customer/destination and message-recipient identity from stored records. Checkout, subscription and Connect setup use the authenticated account. Browser return flags cannot settle rent, link a destination account or grant a paid plan. Profile write guards protect provider identity and entitlement fields.
- Persistent payment attempts reserve exact amounts and destinations under a database lock. Provider events reconcile exact attempt/payment/owner/currency/amount identity, tolerate replay and stale ordering, and fail for retry on durable write errors. Partial refunds preserve net confirmed funds; disputes remain blocked for reconciliation. Legacy name/date settlement fallbacks are removed.
- Offline receipts use integer-cent allocations and append-only reversal records. Pending attempts do not count as received funds. Deposits and other non-rent charges stay out of the rent summary. Direct edits cannot fabricate confirmation or remove settled payment history.
- Occupied-rental setup uses private source files, server drafts, optimistic revisions, typed extraction suggestions, explicit tenancy state, a bounded schedule/defer decision, and a final exact-record preview. Unit, tenancy and charges commit atomically. Repeating an approval returns the same tenancy. No invitation or notice is sent automatically.
- Lease extraction accepts owner-scoped storage objects rather than arbitrary URLs. Sources have a private bucket, size/type limits, PDF page limits, content checks and durable rate limits. Unknown/conflicting facts remain reviewable; model excerpts and page suggestions are not labeled verified evidence.
- Tenancy dates do not implicitly terminate continued month-to-month occupancy. Membership controls permit explicit linked occupants and revocation. Co-signers are denied pending separately scoped document grants. Former-member sharing needs the release review below.
- Tenant repairs support retry identities, shared updates/photos and private owner receipts. Contractor/access snapshots and approved estimates stay private. Completion records actual invoice cost with one expense identity; reopening retains cost and cumulative history.
- Renewal offers persist as proposals and do not change rent when emailed. Applying terms requires a separate executed-source approval, checks the base revision and existing future activity, creates/replaces only reviewed future charges, and applies current rent on the property's effective civil date through a guarded cron.
- Email approvals persist content digests and provider-acceptance state. Recipient identity is derived on the server, duplicate submissions share a provider idempotency key, and uncertain delivery is not labeled delivered.
- Selected history exports produce authenticated JSON manifests with expiring original-file links and tenant filtering. They are not bundled archives. Fixed-schema server outcomes measure import, payment and renewal milestones without message/document content or financial amounts.

Existing commercial plan definitions remain unchanged. The PRD's P2 intake integrations and pricing experiments are not enabled.

## Repeatable validation

Run `npm ci`, then `npm run test:workspace`. PGlite is a committed development dependency; no temporary external install is required. The command runs:

1. Domain tests for tenancy lifecycle, confirmed/partial rent arithmetic, unit identity, calendar schedules, extraction unknowns, approval digests and membership isolation.
2. Real route-handler boundary tests with network access prohibited for anonymous requests.
3. Disposable PostgreSQL-compatible integration tests covering all new migrations, injected atomic rollback, stale/repeated approvals, unit limits, fractional-dollar storage, foreign IDs, partial receipts/refunds, reversals, provider replay/order, repair expense identity, renewal conflicts and effective civil dates, financial/profile write guards and RLS.

Build using the normal deployment environment and `npm run build`. Local builds used nonfunctional placeholders for required provider variables and a 6 GB Node heap; passing does not establish provider connectivity or live-schema compatibility.

## Required release gates

This remains a draft implementation, not a production release. Do not merge or promote it solely because local checks pass.

1. Inventory and back up the actual schema and reconcile legacy money units, manually marked paid rows, active payment links and in-flight attempts. The registered legacy `payments.amount` column is dollars; the migration widens it to `numeric(12,2)` without changing units. No automatic ambiguous historical backfill is authorized.
2. Apply the ordered `20261117*` migrations to an isolated copy of the real schema and validate data reconciliation. The disposable fixture cannot establish compatibility with untracked production schema changes. Deploy schema and application as a coordinated release; financial guards intentionally reject legacy direct-paid mutations.
3. Complete operational reconciliation for failed/expired attempts, dispute resolution and old payment links. A 23-hour retry limit fails closed before provider idempotency retention expires. No automatic fresh charge is created after that limit.
4. Complete scoped co-signer sharing and review former-occupant history boundaries, revocable invitations and all older RLS/service-role routes. Verify member revocation with real signed-in accounts and expired sessions.
5. Verify executed renewal source integrity, correction authors/version evidence, approval replay and conflicting concurrent edits against real provider sandboxes. Statutory notices remain a separately reviewed process. Sending a proposal is not tenant acceptance.
6. Exercise all legacy rent/schedule/expense screens against the new guards; verify partial-balance presentation throughout, online/manual retry recovery and document export expiry/missing originals.
7. Run signed-in browser E2E and human keyboard/screen-reader checks at 320/390/768/1280 px and 200% zoom. Verify dialog focus restoration, draft resumption, back/reload context, tenant privacy and all error/empty states.
8. Expand outcome instrumentation for repairs, failures/reversals and second-rent-cycle retention. Run the pre-specified RentSpree and TurboTenant task study before making any 30% faster claim.

## Deployment access

The connected Vercel account still returned HTTP 403 for the `keywise-apps-projects` team during this work. Team authorization is required before preview/deployment inspection. No production migration, real-money charge, tenant message or statutory notice was executed by this development session.

Preserve all user records on rollback. Keeping the new financial guards while reverting to a legacy application can intentionally block old direct-paid flows; reconcile deployment compatibility rather than dropping history or disabling safety checks casually.

## Batch lease onboarding (November 23)

The lease tracker, tenant onboarding and portfolio onboarding now share the same
occupied-rental import flow. Landlords can drop up to ten documents, extract two
concurrently, review all rentals together, apply one shared building address and
approve the batch. Manual entry uses the same path. Per-document errors retain
uploaded sources for retries; unsupported formats and missing browser MIME types
receive explicit handling. Optional contact and schedule fields are expandable.
Current terms and occupancy still require owner review; dates do not establish
continued occupancy. Existing unit/plan limits remain enforced.

Apply `20261123000000_batch_lease_onboarding.sql` after the existing migrations
before deploying this source. It adds service-role-only batch save/commit RPCs
and updates occupied-import creation to reuse an owner-scoped building. Commits
are atomic across the batch and replay the same approved draft identities.
A failed unit rolls back the entire batch, including newly created buildings.
The migration does not rewrite historical properties or merge existing buildings.

Validation includes regression coverage for missing file metadata, actionable
storage failures, private source ownership, duplicate rental identities, batch
rollback, unit caps, replay and stale drafts. `npm run test:workspace` includes
these checks. A production build with placeholder provider variables verifies
compilation only. Live upload/extraction and signed-in browser acceptance still
require verification. Under-five-minute duplex onboarding remains a target,
not a measured performance claim.

## Connected workflow foundations (November 28)

- Signup and Settings now open the same reviewed lease-import flow as the lease,
  tenant and portfolio screens. The legacy arbitrary-URL document processor is
  retired with an authenticated 410 response. Other documents remain in Documents.
- Invitations and SMS verify the caller and tenancy role before provider access.
  Recipients come from stored tenancy/profile records; revoked members cannot send.
  Invitations cannot be marked sent after a timeout or unconfirmed provider result.
- Receipt extraction shares the private-file, size/type/page and durable quota
  checks used by lease extraction. The receipt UI sends an authenticated storage
  path rather than inline base64. Deductibility remains an owner decision.
- Dashboard rent figures, payment totals and monthly snapshots use confirmed
  partial receipts and exclude non-rent/voided charges. These figures attribute
  receipts to the rent due month; they are not a bank-reconciled cash statement.
- A server-owned attention endpoint scopes every query to the verified owner and
  surfaces missing/exhausted schedules, unreviewed tenancy state, saved imports,
  failed/review payment attempts, repairs, due tasks and expiring documents. Read
  failures or result caps are shown rather than reported as an empty portfolio.

Apply `20261129000000_workspace_server_permissions.sql` before deployment. It
revokes browser-role access to SECURITY DEFINER workspace routines while retaining
service_role access; no user records are changed. Regression checks prohibit live provider calls and
cover role/recipient isolation, revoked access, delivery uncertainty, private file
ownership and limits, action priority and partial-rent snapshot totals. Signed-in
browser checks and real-document acceptance remain separate release validation.

Remaining roadmap: amendments grouped under a tenancy, ongoing rent-schedule
creation, reconciled payment exception resolution, reliable reminder scheduling,
combined tenancy timeline, owner CSV/document-bundle exports, then bank/email
integrations. The attention queue identifies exceptions; it does not resolve them
or send tenant reminders automatically.

Legacy outbound diagnostics: `/api/test-sms` and the unused `/api/send-receipt`
are retired with authentication plus 410 responses. Neither can trigger provider
calls. No current UI caller uses these routes; payment confirmations continue
through the existing guarded communication/ledger workflows.


## Reviewed ongoing rent schedules (November 29)

Payments and the tenancy payment tab now use one server-owned monthly schedule
preview and approval. Suggested dates extend the last recorded rent date and
respect the stored due-day anchor; they remain editable owner-reviewed suggestions.
Each approval covers at most twelve months, preserves cents and existing charges,
clamps month-end dates, and respects confirmed fixed terms. Conflicting rent in
any reviewed month or an upcoming executed renewal blocks approval. A changed
ledger or tenancy invalidates the preview. New charges and an optional owner
review task commit together; retries replay the exact result without duplicates.
No money is collected and no tenant message is sent by schedule approval.

The optional reminder is an in-app owner task, due thirty days before the final
reviewed charge (or today when sooner). It appears in Tasks and the attention
queue. Automated email/SMS reminders and payment exception resolution remain
separate roadmap work. Existing repair, receipt and provider event flows are
unchanged. The old client schedule loop, silent per-row failures, rounded whole
dollars and implicit late-fee defaults are removed.

Apply `20261130000000_reviewed_rent_schedules.sql` before deploying this source.
The additive migration creates a private approval log and server-only RPC; it
also guards newly inserted/reactivated rent dates across writers. Existing
history is not rewritten. Disposable database tests cover rollback, retries,
month-end/leap dates, stale approvals, partial-receipt preservation, conflicts,
fixed-term bounds, renewal conflicts and server-only privileges. Provider calls
are prohibited in schedule tests. Real-account browser acceptance is still
required to measure usability and time savings.


## Lease-first intake and consistent review UI (November 29)

Add Building now starts with the same lease upload used by Add Tenant, instead
of requiring a separate building form first. An explicit vacant-building/manual
option remains available, and the manual building form also links to lease upload.
The importer starts with a focused upload screen and only opens editable fields
after a file or manual entry is chosen. Saved drafts are explicit resume choices;
opening and closing a blank importer creates no empty draft.

A scoped visual system gives the flow one font, consistent field/button sizing,
a three-step indicator, a scrollable review area and persistent action footer.
Repeated address inputs are removed; lease dates/deposit, contacts, rent charges
and source excerpts are progressively disclosed. Existing-unit uploads preserve
unit identity while allowing the document’s extracted rent to populate the form.
All owned property records remain selectable, including legacy records without
the newer is_unit flag. No current-tenancy state is inferred from old lease dates.

This is a UI release using the existing private upload, extraction, draft and
atomic approval APIs. No database migration or tenant communication is required.
Validation includes real component event-handler checks with isolated upload and
extraction services, the workspace regression suite and production compilation.
Actual uploaded-lease usability and completion time remain to be measured.


## Completed PDF investigation (November 29)

A real 35-page completed lease passed local private-source validation and was
submitted through the actual extraction route to the configured provider, with
a local source/authentication double and no production record writes. The provider
returned HTTP 400 because its credit balance was too low. The route had reduced
this to a generic 503, so model extraction accuracy could not be established.
No uploaded lease, tenant contact details or raw provider results are committed
to this repository. Restoring provider credits and rerunning the real PDF remains
a release acceptance dependency; simulated response tests are not an accuracy claim.

Provider failures now have safe error codes and retryability; billing/configuration
failures are logged without document content and do not prompt an immediate retry
loop. Output truncation is rejected, missing core facts are flagged, correctly
grouped dollar strings are normalized without accepting ambiguous amounts, and
multiple tenant contacts remain reviewable without an arbitrary primary recipient.
The extraction prompt distinguishes signatures from term dates, move-in totals
from recurring rent/deposit, and tenant contacts from owner/broker contacts.
The reader has a 100-second request budget within a 120-second server limit.
Unknown/conflicting facts remain unverified owner-reviewed suggestions.

### Follow-up: credits restored and live comparison completed

A one-output-token health probe succeeded after credits were restored. The actual
35-page PDF was then sent to the current Sonnet model and Haiku 5.5 using the shared
request builder. Both pass the ten reviewed facts/contact checks after normalizing
unit-label prefixes. See `lease-reader-evaluation.md` for timing, usage-based costs,
repeat-run details and the limits of this one-document comparison. Production
continues to select Sonnet 4.6; no automatic model/provider switch or billing
recharge was enabled. Content-free request metrics and an on-demand health probe
are available; proactive billing alerts remain a separate provider configuration.


### Saved source recovery

The review card provides an explicit “Read saved lease” action so a saved or partial
draft can be re-extracted without uploading another copy. Rereading refreshes prior
model suggestions while preserving values edited by the owner and existing unit
identity. Previously suggested values become blank if the new reading is unknown,
rather than silently keeping an unsupported old suggestion. The existing owner
review/approval is invalidated by the new reading.


## Existing-unit matching and unreviewed fees (2026-12-01)

Lease intake matches a unique owned unit across punctuation, embedded Unit/Apt/#
labels and missing legacy unit-number metadata. Street, city and postal tokens
must still match; conflicting unit labels, leading-zero differences and duplicate
candidates remain for owner review. Preselected unit identity stays unchanged.

Migration `20261202000000_import_unreviewed_fees.sql` explicitly writes null fee
amount, grace period and type during an atomic import, preventing database
defaults from becoming unreviewed lease facts. It replaces the existing private
commit routine, preserving transaction/replay behavior and service-role grants.
It does not bulk rewrite historical leases. Tenant details display incomplete
fee terms as “Not reviewed”; message context omits incomplete terms and editing
other fields preserves unknown terms and explicit zero values.

Validation covers real database defaults in disposable PostgreSQL, ambiguous and
conflicting unit matches, and fee formatting without invented grace periods.
Production migration/application status must be verified separately.
