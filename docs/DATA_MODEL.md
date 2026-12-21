# Firestore Data Model

## Design Principles

* **Idempotency & Deduplication:** Transactions use deterministic document IDs derived from account and transaction identifiers/fields so repeated scrapes update records in place rather than creating duplicates.
* **Non-Destructive Enrichment:** Scraper writes must use merge semantics so AI categorization and user overrides are not wiped out on re-scrape.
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
* `displayName` (string, optional): name an admin gave it in the Admin tab (`renameAccount`); the scraper's merge writes never touch it. Absent: shown as `<configId> ··<last 4 digits>`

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
* `ai` (object, optional): the model's latest answer, written only by `categorizeWithAi` as an update of this one field, so scrapes and categorization never overwrite each other. Kept even when a rule or manual category wins (ADR-012). Absent = the model has not seen it.
  * `category`: one of the fixed IDs in `shared/src/categories.ts` (`groceries`, `restaurants`, `transport`, `housing`, `health`, `shopping`, `subscriptions`, `travel`, `kids_education`, `insurance_fees`, `transfers_cash`, `income`, `other`). IDs are stored values: add new ones rather than renaming.
  * `subCategory` (string): short free-text English label, e.g. `Supermarket`, `Netflix`
  * `cadence` (`recurring` | `one_off` | `unknown`)
  * `confidence` (number, 0–1): the model's own estimate
  * `model` (string): model ID that produced it, e.g. `gemini-4-hydrogen`
  * `classifiedAtIso` (string)
* `manual` (object, optional): an admin's category from the Categories tab (`setManualCategory`): `category`, `setBy` (uid), `setAtIso`. Choosing the AI's own answer removes it.
* `classification` (object, optional): the category the dashboard shows, derived by precedence manual > rule > AI and written only by the `classifyTransaction` trigger and `applyRules`; never edit it by hand, it is recomputed. `category`, `subCategory` (string | null), `source` (`manual` | `rule` | `ai`), `ruleId` and `ruleSetVersion` (set when `source` is `rule`), `atIso`. Absent = nothing applies. Transactions written before the trigger existed get it at their next write or Apply.
* `updatedAtIso` (string) / `updatedAt` (timestamp): last sync
* `pendingMissedRuns` (number, optional): consecutive successful scrapes that omitted this pending doc

### `system_events`

History shown in the dashboard's Admin tab (System section): builds, scraper container starts and scrape runs. Kept forever (a few hundred documents a year). Admins' browsers read it live (`firestore.rules`), 50 at a time; Load older widens the live query. Types: `FirestoreSystemEventDoc` in `shared/src/firestore-schema.ts` (mirrored in `functions/src/system/api.ts`).

**Document ID** — `build-<Cloud Build id>` for builds (a redelivered notification overwrites); auto ID otherwise.

* `kind` (`build` | `container_start` | `scrape`)
* `atIso` (string): when it happened (build or scrape finish, container start)
* `imageVersion` (string | null): git commit; builds take it from the trigger's `COMMIT_SHA`, the scraper from its `IMAGE_VERSION` build argument
* `ok` (boolean): build passed / every scrape config succeeded; always true for a start
* `details` (map), by kind:
  * `build`: `buildId`, `status` (Cloud Build final status), `failedStep` (first failed step id or null), `durationMs`, `logUrl` — written by the `recordBuild` function from Cloud Build's `cloud-builds` Pub/Sub notifications
  * `container_start`: empty — written by the scraper when its server starts (image swap or NAS reboot)
  * `scrape`: `startedAtIso`, `durationMs`, `results` (per config id: the `/run-scrape` result), `error` (when the run failed before any config), `trigger` (`http`: the NAS cron; `schedule` or `manual`: a command; absent on older events) — written by the scraper after each run that scraped at least one account

Composite indexes (`firestore.indexes.json`): `kind` + `atIso` desc (latest container start) and `kind` + `ok` + `atIso` desc (last successful scrape).

### `commands`

Work for the scraper on the NAS, which the cloud cannot call (ADR-011). Functions create commands (`requestScrape` for Scrape now / Scrape all, `scheduledScrape` daily on days 1–5, then every 3 days); the scraper listens to `status == 'pending'`, claims one at a time in a transaction, runs it, and writes the outcome. Admins' browsers read the collection live (`firestore.rules`) to show progress; nothing else reads or writes it. Kept forever (a few documents a week). Types: `FirestoreScrapeCommandDoc` in `shared/src/firestore-schema.ts` (mirrored in `functions/src/commands/api.ts`).

**Document ID** — auto ID.

* `type` (`scrape`; more kinds can join with their own fields)
* `accountIds` (string[] | null): accounts to scrape; null for all
* `source` (`manual` | `schedule`), `requestedBy` (admin uid | null), `requestedAtIso`
* `status`: `pending` → `running` → `done` | `failed`; or `pending` → `expired`. `done` means the command ran: per-account failures are in `results`. `failed` means the run failed as a whole (`error`)
* `startedAtIso`, `finishedAtIso` (string | null)
* `skipFreshWithinMs` (number): accounts scraped successfully less than this long ago (15 minutes) are skipped, listed in `skipped`
* `expiresAtIso` (string | null): a manual command not started by then (10 minutes; the NAS was off) becomes `expired` instead of running late; null for the schedule, which waits for the NAS
* `results` (map | null): per account scraped, as in scrape events
* `skipped` (string[] | null), `error` (string | null)

A container that stops mid-command (image update, crash, reboot) leaves it `running`; the next container start returns it to `pending`, so it runs again.

### `scrape_state`

One document per account config (`scrape_state/{configId}`), written after that config's results are fully persisted. Drives where its next scrape starts.

* `configId` (string)
* `lastSuccessAtIso` (string): **start** time of the last successful scrape; anything posted while it ran is picked up by the next run's overlap
* `lastStartDateIso` (string): range start that scrape used, for debugging gaps
* `updatedAt` (timestamp)

Next start date = `lastSuccessAtIso` − overlap (default 7 days), or now − first-run lookback (default 60 days) when there is no state, capped at now − max lookback (default 365 days).

### `rule_sets` and `rule_set_versions`

Category rules (ADR-012), read live by admins' browsers (`firestore.rules`) and written only by `applyRules`. Work in progress (rules being edited, evaluation history) stays in the admin's browser (`localStorage`, key `cashflow.categories.workbench.v1`) and is not in Firestore. Types: `RuleSetDoc` in `functions/src/categorization/api.ts`.

* `rule_sets/live`: what classifications use. `version` (number, 1 at the first Apply), `rules`, `updatedAtIso`, `updatedBy` (uid). Absent before the first Apply, which means no rules (version 0). Apply sends the version the work started from and is refused if `live` has moved on, so two admins cannot overwrite each other.
* `rule_set_versions/{version}`: a copy of every applied set, kept forever, for rollback and audit.
* A rule: `id` (stable, e.g. `r-1a2b3c4d`), `pattern`, `matchType` (`exact` | `contains` | `regex`), `category`, `subCategory` (string | null), `enabled`. Matched against the description lowercased, trimmed, with whitespace collapsed: exact first, then the longest `contains`, then the first matching regex (case-insensitive). At most 1000 rules, so a set stays far below Firestore's 1 MiB document limit and Apply is one atomic write.

## Planned (ADR-012, later phases)

* `settings/categorization`: `{ autoAiForUnmatched: boolean }` (false at first): call the AI for new transactions no rule matches.
