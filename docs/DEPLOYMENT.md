# Deployment & Status

Where everything runs, how to operate it, and what is left to do. Start a new session from **Status** and **Next Steps**. The user runs anything that needs their Google sign-in, the NAS or the GCP Console and pastes the output back.

## GCP Resources (project `cashflow-517913`, region `me-west1`)

| Resource | Name / value | Notes |
|---|---|---|
| Firestore | `(default)`, Standard edition, me-west1 | Firebase project on the same GCP project (Blaze plan). Rules in `firestore.rules` (deny all, except admins reading `commands` and `system_events`, and admins and viewers reading `transactions` and `accounts`); indexes in `firestore.indexes.json` |
| Secret | `BANK_CREDENTIALS` | JSON `{ "accounts": [ { id, companyId, invertSign?, credentials } ] }`, edited from the Settings tab (each change: new version, older ones destroyed). Current account: `isracard_main` |
| Scraper service account | `cashflow-scraper-runtime@…` | `roles/datastore.user` (project); Secret Accessor on `BANK_CREDENTIALS`; Artifact Registry Reader on `cloud-run-source-deploy`. One JSON key, stored only on the NAS |
| Credentials service account | `bank-accounts-fn@…` (name kept from before the rename) | Runs only the account credential functions. Secret Accessor + Secret Version Manager on `BANK_CREDENTIALS`; Firebase Authentication Viewer (project). No keys |
| Default compute service account | `941519140362-compute@…` | Runs the other functions and Cloud Build. Editor, which cannot read secret values |
| Artifact Registry | `cloud-run-source-deploy` (Docker, me-west1) | Image `cashflow:<commit-sha>` and `:latest`. Cleanup: delete older than 30 days, keep the 5 newest. `gcf-artifacts` (functions' images) in me-west1 and us-central1: delete older than 1 day |
| Cloud Build trigger | Push to `main`, `cloudbuild.yaml` | Typecheck, all tests, `nas-update.test.sh`, `image-fingerprint.test.sh`; computes the scraper fingerprint and builds `scraper-service/Dockerfile` (context = repo root) only when no `:fp-<fingerprint>` image exists (ADR-021); deploys Firebase (functions, hosting, rules, indexes; ADR-014); then pushes a new image as `:$COMMIT_SHA`, `:latest` and `:fp-<fingerprint>`, or adds `:$COMMIT_SHA` to the existing one. A failing step deploys and pushes nothing. Runs as the default compute service account |
| Cloud Scheduler | job of `scheduledScrape` | 06:00 Asia/Jerusalem, cron `1-5,8-31/3`: days 1–5, then 8, 11, …, 29 (created and updated by the functions deploy) |
| Firebase Hosting | https://cashflow-517913.web.app | The dashboard |
| Firebase Auth | Identity Platform, Google provider only | Accounts pre-created with a `role` claim (ADR-008) |
| Budget alert | `cashflow monthly`, ₪20 | Email at 50/90/100%, no spend cap |

## NAS (QNAP TS-453A, Container Station / Docker 27)

* Shared folder `cashflow-secrets` (administrators only, no recycle bin): `gcp-key.json` (mode `644` so the container's `pptruser` can read it), `nas-update.sh`, `update.log`, `run.log`.
* `nas-update.sh` must be `admin:administrators`, mode `700` (cron runs it as root). A copy over SMB arrives as `rw-rw-rw-`: `chown`/`chmod` again after each copy.
* SSH is off; turn it on only for maintenance. Log in with an administrators-group account, `sudo -i`, then `Q` to leave QNAP's menu.
* `docker` is `/share/CACHEDEV1_DATA/.qpkg/container-station/bin/docker` (not on cron's `PATH`), `curl` is `/sbin/curl`. Port 8080 is taken by QTS, so the container is published on `127.0.0.1:8090` (NAS only, no auth).

**Update** with `scraper-service/scripts/nas-update.sh` (copy in `/share/cashflow-secrets/`): `sh nas-update.sh` moves to `latest`, `sh nas-update.sh <commit-sha>` pins or rolls back (pause its cron line first, or the next run moves back to `latest`). It logs in with the key, pulls, logs out, exits if the container already runs that image or its `/busy` says it is scraping or trusting a device (ADR-021), otherwise recreates the container (command below) and waits up to 30s for the line `listening on port`; if it never appears, it starts the previous image again and exits non-zero.

```sh
docker run -d --name cashflow-scraper --restart unless-stopped \
  -p 127.0.0.1:8090:8080 --memory 2g \
  -v /share/cashflow-secrets/gcp-key.json:/secrets/gcp-key.json:ro \
  -v /share/cashflow-secrets/device-trust:/trust \
  -e GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-key.json \
  -e GOOGLE_CLOUD_PROJECT=cashflow-517913 \
  me-west1-docker.pkg.dev/cashflow-517913/cloud-run-source-deploy/cashflow:<commit-sha>
```

**Cron** lines live in `/etc/config/crontab` (QNAP rewrites `/etc/crontab` on reboot); after editing: `crontab /etc/config/crontab && /etc/init.d/crond.sh restart`.

```
*/15 * * * * (date; PATH=/share/CACHEDEV1_DATA/.qpkg/container-station/bin:/usr/local/bin:/usr/bin:/bin:/sbin sh /share/cashflow-secrets/nas-update.sh; echo) >> /share/cashflow-secrets/update.log 2>&1
0 6 */3 * * (date; /sbin/curl -s -m 900 -X POST http://127.0.0.1:8090/run-scrape; echo) >> /share/cashflow-secrets/run.log 2>&1
```

The second line (scrape every 3 days; QNAP counts `*/3` from day 0, so days 3, 6, …, 30) is replaced by `scheduledScrape`: delete it once a "scheduled" scrape shows in the System tab history. Until then both run; the container's lock keeps them from overlapping.

Scrape by hand: Scrape… in the Settings tab (pick the accounts, and optionally a start date), or `curl -X POST http://127.0.0.1:8090/run-scrape` on the NAS. Logs: `docker logs cashflow-scraper`.

**Device trust (ADR-017).** Banks that send an SMS code to an unknown device (today Hapoalim; the list is `scraper-service/src/trust-sites.ts`) get a saved device trust that their scrapes restore. Renew it when adding such a login, and when its scrapes time out "waiting for redirect" at the login (reportedly about every 30 days):

1. Settings tab → **Trust device…** → pick the account → Start → the NAS logs in and the bank sends the SMS → type the code in the box that opens in its row → "Trusted at …". A refused code asks for a new one (3 tries); the NAS waits 5 minutes for each code.
2. Scrape… that account.

Without the dashboard: `docker exec -it cashflow-scraper node dist/trust-device.js [accountId]` asks for the code in the terminal (the account id is needed only when several logins need a trust).

Once only, before the first trust: the folder, owned by the container's user (`docker exec cashflow-scraper id -u` prints its uid): `mkdir -p /share/cashflow-secrets/device-trust && chown <uid> /share/cashflow-secrets/device-trust && chmod 700 /share/cashflow-secrets/device-trust`. The container must mount it: `docker inspect -f '{{range .Mounts}}{{.Destination}} {{end}}' cashflow-scraper` lists `/trust` (a container from before ADR-017 does not: `docker rm -f cashflow-scraper && sh nas-update.sh`).

## Dashboard and Functions (Firebase)

Deployed by the Cloud Build trigger on every push to `main` (ADR-014), after the tests pass: `firebase-tools@16.0.1 deploy --only firestore:rules,firestore:indexes,functions,hosting --force`. Predeploy hooks build `functions/lib` and `dashboard/dist`. `--force` deletes functions removed from the code and indexes missing from `firestore.indexes.json`, so an index made only in the console is removed on the next push: add indexes to the file. Unchanged functions are skipped, and only changed dashboard files are uploaded. The dashboard shows its build under the app name in the top bar ("<commit> · <build time>"; `+local` marks a build from uncommitted changes), so a reload tells whether the browser runs the latest push.

A deploy from the dev PC still works (for example to retry without a push; the next push deploys its own commit again):

```powershell
firebase deploy --only "firestore:rules,firestore:indexes,functions,hosting"   # quotes needed in PowerShell
```

* Users and bank logins are managed in the Settings tab. Bootstrapping a first admin without the dashboard: a JSON file `{"users":[{"localId":"<random id>","email":"<email>","emailVerified":true,"customAttributes":"{\"role\":\"admin\"}"}]}` and `firebase auth:import <file>`; Google sign-in attaches on first use.
* `dashboard/.env` holds the web app config (committed; it identifies the project and is not a secret).
* Local dashboard: `npm run dev -w @finance-lab/dashboard` → http://localhost:5173 against the real project.
* Preview link, to try the local dashboard from anywhere (a phone on mobile data): `npm run preview:deploy` builds `dashboard/dist` and publishes it to the Hosting channel `preview`, https://cashflow-517913--preview-ri9xavpy.web.app (the same link each time; each publish restarts its 30 days). Only the website: it talks to the live functions, rules and data, so a backend change shows only after a push. The live site is untouched. Uncommitted changes are included, marked `+local` under the app name.
* Removing or renaming a function makes the next deploy ask whether to delete the old one in the cloud; answer yes (`listSystemEvents` was removed on 2026-12-21 when the history went live; the five bank account functions were renamed to `*Credential*` the same day, and `saveDraftRules` never shipped).
* A new function that needs its own service account: create the account and its grants in the Console first, or the deploy fails (see `functions/src/credentials/handlers.ts`).

## Status (as of 2026-12-21)

**Deployed and verified (2026-12-21):** Home tab (totals, categories, income / outgoing, accounts with next charge and pending, card names from the Settings tab); Categories tab phases 1–3 (rule workbench, manual categories, Categorize by AI: 7 transactions categorized by `gemini-4-hydrogen` on Vertex AI, Adjust rules), since replaced by the name map (ADR-013, not deployed yet); the credentials rename (old `*BankAccount*` functions deleted at deploy); the scrape schedule `1-5,8-31/3`.

**Done and verified earlier:** scraper on the NAS with daily auto-update and rollback; Cloud Build trigger with tests; dashboard sign-in with pre-created accounts and roles; Admin tab with users, live system history (builds, starts and scrapes appear without a refresh) and bank accounts (list, Show, add; an account added from the tab, `cal` (Visa Cal), scraped successfully).

**Scrape commands (ADR-011): working.** On 2026-12-21: functions and rules deployed, NAS updated by hand with `nas-update.sh`, Scrape now ran end to end (row progress, then a "manual" scrape event). The read rule for `commands` needed a second `firebase deploy --only firestore:rules` before the dashboard could follow progress. The live history (`2aad45c`) is deployed too; `listSystemEvents`, which the deploy kept, was deleted with `firebase functions:delete listSystemEvents --region me-west1 --force`.

| Remaining | Status |
|---|---|
| First scheduled scrape (2026-12-23 06:00) shows as "scheduled" in the history | Pending; then delete the scrape line from the NAS crontab |

## Next Steps

1. **After 2026-12-23 06:00** (schedule `1-5,8-31/3` deployed 2026-12-21): check for a "Scrape · scheduled" row in the System tab history. Then remove the `run-scrape` line from `/etc/config/crontab` on the NAS (SSH, see NAS above) and reload cron. If no scheduled scrape appears, check the Cloud Scheduler job of `scheduledScrape` in the Console and the function's logs.
2. **Switch to the name map (ADR-013)**, built and tested, not deployed:
   1. Push to `main`: the trigger deploys everything and deletes the rules-era functions (`--force`). Check the build in Cloud Build → History; if the deploy step fails on a missing permission, grant that role to the default compute service account and run the trigger again.
   2. Delete the `rule_sets` and `rule_set_versions` collections in the Firebase console (Firestore → ⋮ → Delete collection). No data migration: a `classification` without `byUser` (rules era) reads as none, so the next step redoes it; leftover `ai` and `manual` fields are ignored. If an earlier draft of ADR-013 was deployed and its "Categorize" was run, also delete the `settings` collection: its map entries have the old shape.
   3. Transactions tab: filter "Not categorized", select all, "Categorize selected". The first run asks the AI about every name (a few minutes at most); a small selection first is a cheap test.
   4. Check: names set to ask each time are highlighted; a dropdown change sets that row alone, with the Manual badge; "Categorize selected" on a selection with Manual rows asks whether to reset them; the next scrape categorizes its new transactions on its own (`categorizeOnScrapeEnd` in the function logs).
3. **Eval set:** transactions set manually (`byUser: true`) are the labels to compare models with Genkit evals.
4. **Classifier package** in a separate project, replacing the AI behind `NameClassifier`; decide then how Functions install it (private registry or bundled tarball).

Smaller follow-ups: `nas-update.sh` could delete the replaced image after a successful swap; the dashboard bundle (~810 kB, mostly the Firestore SDK) could be code-split.

## Verified Facts

* Vertex AI (`aiplatform.googleapis.com`, shown in the Console as "Agent Platform API") accepts `gemini-4-hydrogen` at location `global` through Genkit's pass-through model name (2026-12-21); the functions' default compute service account needs no extra role to call it.
* Isracard rejects Google Cloud egress IPs (Cloud Run test, 2026-12); the same image works from the home IP (ADR-005).
* Isracard purchases come back negative, so `isracard_main` needs no `invertSign`.
* Re-scraping is idempotent: a second run over the same range kept 132 transactions (IDs stable).
* `nas-update.sh` swapped images automatically (2026-12-18) and reports "nothing to do" when unchanged; Docker's "password will be stored unencrypted" warning is expected (it logs out right after the pull).
* A Google sign-in attaches to an account pre-created with `firebase auth:import` and keeps its UID and role; an unlisted Google account is refused and no account is created.
* Firebase deploy builds run through Cloud Build too; `recordBuild` ignores them (no trigger id). Two of them, from before that fix (2026-12-20 19:38, 19:49), sit in the history without a version.

## Gotchas

* PowerShell splits `--only a,b` at the comma: quote the list.
* Firebase Hosting lets browsers cache `index.html` for an hour by default, so a new deploy looked missing; `firebase.json` now sends `no-cache` for `index.html` and for `/` (Vite's hashed `assets/` stay cached for a year). The page is opened at `/`, which the `/index.html` rule does not match, so until 2026-12-25 a phone still kept the old page for up to an hour.
* On Windows the Firebase CLI turns `/` in predeploy commands into `\`, so the hooks use folder names (`-w functions`, `-w dashboard`), not `@finance-lab/...`.
* Functions must import `functions/src/setup.ts` first: ES imports run before the importing file's code, so `setGlobalOptions` in `index.ts` came too late and functions deployed to us-central1.
* `functions/` deploys alone (Cloud Build installs only its own `package.json`): it cannot import the `shared` workspace package, so its `api.ts` files mirror the shared types (keep both in step). `gcp-build` is empty because `lib/` is compiled locally. The Node version is set only by `engines.node`.
* The Dockerfile compiles only `shared` and `scraper-service`: the root `npm run build` also compiles packages that are not in the image (`TS5058`), which silently broke every image build for two days in 2026-12. Build failures now show in the System tab history.
* The Docker build context is the repo root; image names must be lowercase; TypeScript 7's `tsc` needs a newer Node than the Puppeteer image, hence the two-stage Dockerfile.
* Test runs sometimes fail every file at `describe` ("Cannot read properties of undefined (reading 'config')"), usually right after files changed. Vitest's on-disk module cache caused it twice and is off (`vitest.config.ts`); the rest is unexplained. It shows up most right after a `tsc` or Vite build. Waiting rarely helps; running a single small file first (`npx vitest run shared/src/categories.test.ts`), then the whole suite, cleared it every time on 2026-12-21. On 2026-12-22 that did not help from a Git Bash shell in `/d/Projects/cashflow`, while `cd D:/Projects/cashflow` (upper-case drive letter) passed at once; the lower-case path then passed too, so the drive letter's spelling is a lead, not a proven cause. Never seen in Cloud Build.
* Claude Code's safety check blocks running `nas-update.sh` (it contains `docker rm`); the user runs it, or `nas-update.test.sh`, themselves.
* A new npm workspace needs a plain `npm install` first; `npm install -w <new>` before that fails ("reading 'location'").
* Genkit flows' inferred types reference Genkit's nested Zod, so `declaration: true` fails (TS2883); `functions/tsconfig.json` and `tsconfig.test.json` turn declarations off.
* `shared/src/firestore-schema.ts` has mixed CRLF/LF line endings; editing tools that normalize them turn a small change into a whole-file diff.
* Console-created service account IDs derive from the display name.
