# Firestore Data Model

## Design Principles

* **Idempotency & Deduplication:** Transactions use deterministic document IDs derived from account and transaction identifiers/fields so repeated scrapes update records in place rather than creating duplicates.
* **Non-Destructive Enrichment:** Scraper writes must use merge semantics so `classification` is not wiped out on re-scrape.
* **Separation of Raw/Normalized vs. AI Output:** Keep raw scraped fields clear and store AI classification metadata explicitly (category, confidence, status/version) so prompt or model changes can be audited or re-run.

## Collections

### `accounts`

Represents bank accounts and credit cards. Document ID: `{configId}_{accountNumber}` with `/` replaced by `_` (Firestore forbids `/` in IDs).

* `configId` (string): logical account key from configuration
* `companyId` (string): scraper provider identifier (`leumi`, `max`, etc.)
* `accountNumber` (string): account or card identifier as reported by the scraper
* `balance` (number | null): latest reported balance
* `currency` (string): balance currency (currently always `ILS`)
* `lastUpdatedIso` (string) / `lastUpdated` (timestamp): last successful sync
* `displayName` (string, optional): name an admin gave it in the Settings tab (`renameAccount`); the scraper's merge writes never touch it. Absent: shown as `<configId> ··<last 4 digits>`

### `transactions`

Represents individual financial movements/charges.

**Document ID** — first 24 hex chars of SHA-256 over a JSON-encoded key (so free text cannot mimic another part):

* with an identifier: `[accountId, "id", identifier, isoDate, occurrence]`
* without one: `[accountId, "tx", isoDate, chargedAmount, description, occurrence]`

Date is always included because some sources reuse identifiers across installments (Isracard/Amex); the scraper shifts each installment's date by a month. Amount is excluded from identifier keys so a pending estimate that settles to a different final amount keeps its ID.

`occurrence` numbers transactions sharing a key within one scrape. Each group is sorted deterministically first (completed before pending, then description, memo, processed date, amounts, type), so IDs don't depend on the order the source returns rows.

**Pending lifecycle** — pending transactions often lack an identifier and receive a new ID once completed. A pending doc is deleted after **two consecutive** successful scrapes of its account omit it while it lies inside the scraped range (from one day after the range start, since sources filter by whole local days); the first miss only sets `pendingMissedRuns`, and being seen again clears it. Cleanup is skipped for an account when its scrape returned no transaction list or any row was skipped as invalid, because then a missing pending doc proves nothing.

* `accountId` (string): reference key to the account/card doc
* `companyId` (string): scraper provider identifier
* `date` (string): transaction date (ISO); transactions with unparseable dates are skipped, not stored
* `processedDate` (string | null): settlement/processing date
* `chargedAmount` (number): amount in the source's own sign convention, as scraped
* `chargedCurrency` (string): ISO code of the billing currency of `chargedAmount`/`signedAmount`, defaults to `ILS`; symbols some sources send (Visa Cal: `₪`, `$`) are mapped to codes. Documents written before 2026-12-21 may still hold `₪` until re-scraped
* `signedAmount` (number): normalized amount, negative = money out; use this for aggregation, grouped by `chargedCurrency`
* `direction` (`debit` | `credit` | `neutral`): derived from type, sign and the account's `invertSign` setting
* `originalAmount` (number): amount before currency conversion (equals `chargedAmount` for ILS)
* `originalCurrency` (string): ISO currency code, defaults to `ILS`
* `description` (string): merchant or transaction description, whitespace-collapsed
* `memo` (string): additional notes/details if provided
* `status` (`pending` | `completed`)
* `type` (string): transaction type from scraper
* `classification` (object, optional): the transaction's category (ADR-013), written only by the categorization functions (the post-scrape job, `categorizeSelected`, `setCategory`, `resetCategory`). Absent = not categorized yet (the job has not run, the model failed on the name, or an admin reset it; the next post-scrape run categorizes it again).
  * `category`: a category id from `settings/categories` (it starts with the built-in ones in `shared/src/categories.ts`: `groceries`, `restaurants`, `transport`, `housing`, `health`, `shopping`, `subscriptions`, `travel`, `kids_education`, `insurance_fees`, `transfers_cash`, `income`, `other`; admins add more, ADR-019), or null: an ask-each-time name whose transaction has not been set manually yet ("needs category"). IDs are stored values and never change.
  * `subCategory` (string | null): short free-text English label, e.g. `Supermarket`, `Netflix`
  * `byUser` (boolean): true = set manually on this transaction (categorizing skips it unless the admin resets it); false = from the name map. A `classification` without `byUser` (earlier designs) reads as none.
  * `byRule` (true, optional): from a name map entry an admin set (shown as *Rule*); absent: from the AI's entry (*AI*), or set manually.
* `note` (string, optional): free text an admin wrote, at most 500 characters, line breaks kept; written only by `setNote` (from the transaction dialog, one transaction at a time), which removes it when saved empty. The scraper's merge writes never set it, so it survives re-scrapes (a pending row the scraper deletes takes its note with it). Shown under the memo, labeled *Note*; the Transactions tab's text filter matches it.
* `updatedAtIso` (string) / `updatedAt` (timestamp): last sync
* `pendingMissedRuns` (number, optional): consecutive successful scrapes that omitted this pending doc

### `system_events`

History shown in the dashboard's System tab: builds (shown as *Releases*: tests, scraper image and Firebase deploy, ADR-014), scraper container starts, scrape runs and categorization runs. Kept forever (a few hundred documents a year). Admins' browsers read it live (`firestore.rules`), 50 at a time; Load older widens the live query. Types: `FirestoreSystemEventDoc` in `shared/src/firestore-schema.ts` (mirrored in `functions/src/system/api.ts`).

**Document ID** — `build-<Cloud Build id>` for builds: each status notification (queued, running, finished) overwrites the same document, and a redelivered one rewrites it; `recordBuild` writes in a transaction and never replaces a later stage with an earlier one, since Pub/Sub does not keep order. Auto ID otherwise.

* `kind` (`build` | `container_start` | `scrape` | `categorize`)
* `atIso` (string): when it happened (build or scrape finish, container start); a queued or running build's or scrape's start (or creation) time until it finishes
* `imageVersion` (string | null): git commit; builds take it from the trigger's `COMMIT_SHA`, the scraper from its `IMAGE_VERSION` build argument
* `ok` (boolean): build passed / every scrape config succeeded; always true for a start; false while a build is queued or running
* `details` (map), by kind:
  * `build`: `buildId`, `status` (Cloud Build status: `QUEUED` or `WORKING` while in progress, then the final one), `failedStep` (first failed step id or null), `durationMs` (null until finished), `logUrl`, `steps` (each step's `id` and `status`, in order; absent before 2026-12-23), `error` (Cloud Build's `failureInfo.detail` for a failure, else null), `scraperFingerprint` (the scraper image this release ships, from the `fingerprint` step; passed releases from 2026-12-24 only, ADR-021) — written by the `recordBuild` function from Cloud Build's `cloud-builds` Pub/Sub notifications
  * `container_start`: empty — written by the scraper when its server starts (image swap or NAS reboot)
  * `scrape`: `startedAtIso`, `durationMs`, `results` (per config id: the `/run-scrape` result), `error` (when the run failed before any config), `trigger` (`http`: the NAS cron; `schedule` or `manual`: a command; absent on older events), `skipped` (accounts left out as already up to date; absent when none), `newerImage` (the newest release's commit, when the NAS ran an older scraper image than it ships; ADR-021), `running` and `plannedAccounts` (while running only: true, and the accounts the run means to scrape) — written by the scraper as running (`ok` false, no results) just before the first account it scrapes, then replaced by the outcome in the same document; a run stopped mid-way (NAS or container restart) stays running and the System tab shows it as "?" after 2 minutes per planned account; a run that skipped every account as fresh writes only its outcome, `ok` true with empty `results` and the `skipped` accounts, so the history shows the request was handled
  * `categorize`: `trigger` (`manual`: Categorize selected; `scrape`: the post-scrape job), `considered` (transactions it looked at), `categorized` (transactions whose category changed), `fromMap` / `fromAi` (transactions whose name the map already had / the AI answered in this run) and `needCategory` (of those, ask-each-time names; all three absent on records before 2026-12-23 15:30), `model` (null when no name needed the AI), `newNames`, `askEachTimeNames`, `failedNames`, `error` (first failed AI call, or why the run failed; else null), `durationMs`, `running` (true from the start until the run ends; absent on earlier records); `imageVersion` null; `ok` false when any name failed or the run threw — written by `categorizeSelected` and `categorizeOnScrapeEnd` as running when a run starts and replaced when it ends, so a run stopped at the function timeout stays running and the System tab shows it as "?" after 10 minutes (a post-scrape run with nothing to categorize deletes its record)

Composite indexes (`firestore.indexes.json`): `kind` + `atIso` desc (latest container start) and `kind` + `ok` + `atIso` desc (last successful scrape).

### `commands`

Work for the scraper on the NAS, which the cloud cannot call (ADR-011). Functions create commands (`requestScrape` for Scrape…, with the accounts ticked or null for all, and `startDateIso` when the admin chose where to start (midnight UTC of that day; `skipFreshWithinMs` is then 0), `scheduledScrape` daily on days 1–5, then every 3 days, `requestTrust` for Trust device…, ADR-017); the scraper listens to `status == 'pending'`, claims one at a time in a transaction, runs it, and writes the outcome. Admins' browsers read the collection live (`firestore.rules`) to show progress; nothing else reads or writes it. Kept forever (a few documents a week). Types: `FirestoreScrapeCommandDoc` and `FirestoreTrustCommandDoc` in `shared/src/firestore-schema.ts` (mirrored in `functions/src/commands/api.ts`).

**Document ID** — auto ID.

* `type` (`scrape` | `trust`); the fields below are a scrape's, and a trust's follow the list
* `accountIds` (string[] | null): accounts to scrape; null for all
* `source` (`manual` | `schedule`), `requestedBy` (admin uid | null), `requestedAtIso`
* `status`: `pending` → `running` → `done` | `failed`; or `pending` → `expired`. `done` means the command ran: per-account failures are in `results`. `failed` means the run failed as a whole (`error`)
* `startedAtIso`, `finishedAtIso` (string | null)
* `skipFreshWithinMs` (number): accounts scraped successfully less than this long ago (15 minutes) are skipped, listed in `skipped`
* `expiresAtIso` (string | null): a manual command not started by then (10 minutes; the NAS was off) becomes `expired` instead of running late; null for the schedule, which waits for the NAS
* `results` (map | null): per account scraped, as in scrape events
* `skipped` (string[] | null), `error` (string | null)

A container that stops mid-command (image update, crash, reboot) leaves it `running`; the next container start returns it to `pending`, so it runs again.

A **trust** command (ADR-017) renews one account's device trust: `accountIds` holds that one account, `source` is `manual`, `expiresAtIso` is set (10 minutes), and instead of `results`, `skipFreshWithinMs` and `skipped` it has:

* `step` (`logging-in` → `waiting-for-code` → `checking-code` | null): where the running trust is; null before it starts and after it ends
* `code` (string | null): the SMS code an admin typed, written by `submitTrustCode`; the scraper clears it the moment it reads it
* `codeRefused` (boolean): the bank refused the last code, so the dashboard asks for a new one

An interrupted trust is not run again (that would send an unasked SMS): the next container start marks it `failed`.

### `scrape_state`

One document per account config (`scrape_state/{configId}`), written after that config's results are fully persisted. Drives where its next scrape starts.

* `configId` (string)
* `lastSuccessAtIso` (string): **start** time of the last successful scrape; anything posted while it ran is picked up by the next run's overlap
* `lastStartDateIso` (string): range start that scrape used, for debugging gaps
* `updatedAt` (timestamp)

Next start date = `lastSuccessAtIso` − overlap (default 7 days), or now − first-run lookback (default 60 days) when there is no state, capped at now − max lookback (default 365 days).

### `settings/merchant_categories`

The name map (ADR-013, ADR-015): one document, written by the categorization job (names missing from it) and by `editRules` (an admin's changes); admins' browsers read it to edit rules (`firestore.rules`). Types: `NameMapDoc` in `functions/src/categorization/api.ts`.

* `names`: normalized description (lowercase, trimmed, whitespace collapsed) → entry. A normal name: `{ category, subCategory (string | null) }`; an ask-each-time name: `{ askEachTime: true }`. `byUser: true` on an entry: an admin set it in Edit rules; absent: the AI's answer. `memoRules` (absent when none; only admins set them, ADR-018, ADR-022): an ordered list of conditions `{ contains, minAmount?, maxAmount?, category, subCategory (string | null) }`; `contains` is one or more comma-separated texts, stored tidied ("a, b"), or empty when only the amount counts; `minAmount`/`maxAmount` (numbers, absent when open) bound the transaction's `signedAmount` as the Transactions tab's Amount filter does (plain bounds compare the size, a negative one compares signed amounts); a condition has text, an amount or both. A transaction matching every part a condition has (memo contains any of its texts, case and spacing ignored; amount in range) takes the first such condition's category instead of the entry's own. The job only adds missing names, so it never changes an admin's entry; to have the AI answer a name again, remove it in Edit rules.
* About 150 bytes a name, so thousands fit in Firestore's 1 MiB document limit. Each run of the job reads and writes it once, inside a transaction.

### `settings/categories`

The categories list (ADR-016): one document. Everyone with a role reads it (`firestore.rules`): the Categorization tab shows and edits it, Edit rules and the Transactions tab's sub-category filter pick from it, and the categorization job sends it to the AI. Written only by the admin-only `editCategories` function. Types: `CategoriesDoc` in `functions/src/categorization/api.ts`.

* `categories`: array, in display order. Each: `id` (the category id transactions and the name map store), `label`, `description` (what belongs in it, for the AI), `labelHe` (optional: the name shown in Hebrew; absent shows `label`, ADR-023), `subCategories` (array, sorted by label, of `{ id, label, labelHe? }`; `id` is what `subCategory` stores), `excludeFromTotals` (true, optional; absent means false): Home leaves the category's transactions out of its totals and spending, and the AI is never offered it (ADR-020)
* Created once (2026-12-23, by a one-time import since removed) from the 13 built-in categories (`CATEGORY_INFO`) plus every sub-category the name map and the transactions used, each with its text as both id and label, so stored data needed no rewrite. Without the document, everything falls back to the built-in categories with no sub-categories.
* A fixed list: the AI may answer only with a listed sub-category of the category (anything else is saved as none), and `editRules` refuses an unlisted one. Values are matched by id, then by id or label ignoring case and spacing.
* `editCategories` moves a sub-category (every name map entry and transaction of it, in its category, to another listed one or to none; the map first, in a transaction) or removes one, refused while any entry or transaction uses it. It also adds a sub-category (its label becomes its id, with " (2)" and so on when a renamed one kept that text), renames one, or updates a category's label and description; ids never change, so no stored data does. It adds a category at the end of the list (its id made from its label, e.g. "Pets & vet" → `pets_vet`, with `_2` and so on when taken; at most 40) and removes one, refused while any entry, memo condition or transaction uses it, and always for `other` (ADR-019). Adding or updating a category may set or clear `excludeFromTotals`, never on `other`; an update without it keeps the current value (ADR-020). Labels are unique, ignoring case and spacing, within a category's sub-categories and among the categories. Every screen takes labels and the category order from this document.

### `user_settings`

Per-user preferences (ADR-023), one document per user, id = the Auth uid. The user reads their own (`firestore.rules`); only the `setLanguage` function writes it, for its caller. Types: `UserSettingsDoc` in `functions/src/preferences/api.ts`.

* `language` (`en` | `he`, optional): the dashboard's language. Absent: the browser's language decides.
