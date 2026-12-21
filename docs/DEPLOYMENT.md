# Deployment & Status

Where the scraper runs today, how it is wired, and what is left to do. Update the status table whenever a step changes.

## Current Runtime (as of 2026-12-17)

The scraper runs as a Docker container on a home **QNAP TS-453A** (x86-64, Container Station / Docker 27), not on Cloud Run. Isracard rejects requests from Google Cloud egress IPs (see ADR-005), while the same image works from the home IP.

```
GitHub push (main)
  └─▶ Cloud Build trigger (scraper-service/cloudbuild.yaml: test, build)
        └─▶ Artifact Registry me-west1 (cloud-run-source-deploy/cashflow:<commit-sha> + :latest)
                                                   │ daily cron: nas-update.sh pulls :latest
QNAP: container "cashflow-scraper" ◀───────────────┘
  ▲  cron every 3 days: curl POST http://127.0.0.1:8090/run-scrape
  ├─▶ Secret Manager: BANK_CREDENTIALS
  └─▶ Firestore (default): accounts, transactions, scrape_state
```

## GCP Resources (project `cashflow-517913`, region `me-west1`)

| Resource | Name / value | Notes |
|---|---|---|
| Firestore | `(default)`, Standard edition, me-west1 | Firebase project linked to the same GCP project (Blaze plan) |
| Secret | `BANK_CREDENTIALS` | JSON `{ "accounts": [ { id, companyId, invertSign?, credentials } ] }`; current config id `isracard_main` (Isracard needs `id`, `card6Digits`, `password`; `invertSign` not needed) |
| Bank accounts service account | `bank-accounts-fn@cashflow-517913.iam.gserviceaccount.com` | Runs only the five bank account functions. Secret Accessor and Secret Version Manager on `BANK_CREDENTIALS` only; Firebase Authentication Viewer (project), for the admin check. No keys. The default compute account, which runs the other functions and Cloud Build, has no access to the secret |
| Runtime service account | `cashflow-scraper-runtime@cashflow-517913.iam.gserviceaccount.com` | `roles/datastore.user` (project); Secret Accessor on `BANK_CREDENTIALS` only; Artifact Registry Reader on `cloud-run-source-deploy` only. One JSON key, stored only on the NAS |
| Artifact Registry | `cloud-run-source-deploy` (Docker, me-west1) | Image `cashflow`, tagged with the commit SHA; `latest` moves to each build that passes tests. Cleanup policies: Delete (older than 30 days) + Keep (5 most recent versions); Keep wins, so `latest` and the last 4 rollback targets always stay |
| Cloud Build trigger | Push to `main`, config file `scraper-service/cloudbuild.yaml` | Runs typecheck, tests and the `nas-update.sh` test, then builds `scraper-service/Dockerfile` (context = repo root) and pushes `:$COMMIT_SHA` and `:latest`; a failing step pushes nothing. No deploy step. Runs as the default compute service account |

## NAS Setup

* Shared folder `cashflow-secrets` (administrators only, no recycle bin) holds `gcp-key.json` (mode `644` so the container's `pptruser` can read it), `nas-update.sh`, `run.log` and `update.log`.
* `nas-update.sh` must be `admin:administrators`, mode `700`: cron runs it as root, so anyone able to edit it could run commands as root. A file copied in over SMB arrives as `rw-rw-rw-` and needs `chown`/`chmod` again after each copy.
* Paths on this NAS: `docker` is `/share/CACHEDEV1_DATA/.qpkg/container-station/bin/docker` (not on cron's `PATH`), `curl` is `/sbin/curl`.
* SSH with an administrators-group account; `sudo -i`, then choose `Q` to leave QNAP's console menu. Port 8080 is taken by QTS, so the container is published on `127.0.0.1:8090` (reachable only from the NAS itself; no auth needed).

Pull an image (log out afterwards so the key copy in Docker's config is removed):

```sh
cat /share/cashflow-secrets/gcp-key.json | docker login -u _json_key --password-stdin https://me-west1-docker.pkg.dev
docker pull me-west1-docker.pkg.dev/cashflow-517913/cloud-run-source-deploy/cashflow:<commit-sha>
docker logout me-west1-docker.pkg.dev
```

Update with `scraper-service/scripts/nas-update.sh`, copied to `/share/cashflow-secrets/`:

* `sh /share/cashflow-secrets/nas-update.sh` updates to `latest`; `... nas-update.sh <commit-sha>` pins or rolls back to a specific build.
* It pulls first (a failed pull leaves the running container alone), always logs out, and exits without changes if the container already runs that image.
* Otherwise it recreates the container with the command below and waits up to 30s for the startup log line. If that never appears, it starts the previous image again and exits non-zero.

Run the container manually:

```sh
docker run -d --name cashflow-scraper --restart unless-stopped \
  -p 127.0.0.1:8090:8080 \
  --memory 2g \
  -v /share/cashflow-secrets/gcp-key.json:/secrets/gcp-key.json:ro \
  -e GOOGLE_APPLICATION_CREDENTIALS=/secrets/gcp-key.json \
  -e GOOGLE_CLOUD_PROJECT=cashflow-517913 \
  me-west1-docker.pkg.dev/cashflow-517913/cloud-run-source-deploy/cashflow:<commit-sha>
```

Manual run: Scrape now / Scrape all in the dashboard's Admin tab (Bank accounts), or on the NAS `curl -X POST http://127.0.0.1:8090/run-scrape`. Logs: `docker logs cashflow-scraper`.

Scheduled scrapes move to the cloud (ADR-011): `scheduledScrape` (Cloud Scheduler, 06:00 Israel time on days 1, 4, 7, …, 31) queues a Scrape all command that the container picks up. Once its first run shows in the history as "scheduled", delete the scrape line below from `/etc/config/crontab` and reload cron; keep the update line. Until then both run; the container's lock keeps them from overlapping.

Schedule: the line below goes in `/etc/config/crontab` (QNAP rewrites `/etc/crontab` on reboot), then `crontab /etc/config/crontab && /etc/init.d/crond.sh restart`.

QNAP's cron counts `*/3` in the day-of-month field from 0, so this runs on days 3, 6, 9, …, 30 (not 1, 4, 7, …); a month boundary gives a 4-day gap, which the 7-day scrape overlap absorbs. The overlap was 14 days until 2026-12-20, so the runs recorded below start 14 days back.

```
0 6 */3 * * (date; /sbin/curl -s -m 900 -X POST http://127.0.0.1:8090/run-scrape; echo) >> /share/cashflow-secrets/run.log 2>&1
```

Auto-update runs daily at 05:00, an hour before scrapes, so a new container never replaces one mid-scrape. Cron's `PATH` does not include Docker, so the line sets it.

```
0 5 * * * (date; PATH=/share/CACHEDEV1_DATA/.qpkg/container-station/bin:/usr/local/bin:/usr/bin:/bin:/sbin sh /share/cashflow-secrets/nas-update.sh; echo) >> /share/cashflow-secrets/update.log 2>&1
```

## Dashboard and Functions (Firebase)

Deployed from the dev PC with the Firebase CLI (`firebase.json`, `.firebaserc` at the repo root); Cloud Build does not deploy them. Site: `https://cashflow-517913.web.app`.

One-time setup (Firebase Console, project `cashflow-517913`):

1. **Web app** (done 2026-12-20: `cashflow-dashboard`, config committed in `dashboard/.env`): Project settings → Your apps → Add app → Web (no Hosting checkbox needed), or `firebase apps:create web cashflow-dashboard`. Put its config in `dashboard/.env` (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`); `firebase apps:sdkconfig web <appId>` prints the values. The web config identifies the project and is not a secret.
2. **Google sign-in:** Authentication → Sign-in method → Google → Enable.
3. **Identity Platform:** Authentication → Settings → upgrade to Firebase Authentication with Identity Platform (required for blocking functions; free at this scale; cannot be undone).
4. **Users:** create each allowed account ahead of time with its role claim. Until the Admin tab exists: a JSON file `{"users":[{"localId":"<random id>","email":"<email>","emailVerified":true,"customAttributes":"{\"role\":\"admin\"}"}]}` and `firebase auth:import <file>` (the CLI's own sign-in is enough; no `gcloud`). The account appears with no provider; Google attaches on first sign-in.
5. **Bank accounts service account** (before the first deploy of the bank account functions, which fails without it). Google Cloud Console, project `cashflow-517913`:
   1. IAM & Admin → Service Accounts → Create service account. Name `bank-accounts-fn`; skip the optional role and user steps (no project roles there, no keys).
   2. Security → Secret Manager → `BANK_CREDENTIALS` → Permissions → Grant access. Principal `bank-accounts-fn@cashflow-517913.iam.gserviceaccount.com`; roles **Secret Manager Secret Accessor** and **Secret Manager Secret Version Manager**.
   3. IAM & Admin → IAM → Grant access. Same principal; role **Firebase Authentication Viewer** (reads the caller's account for the admin check).
6. **Deploy:** `firebase deploy --only firestore:rules,functions,hosting` (in PowerShell, quote the list: `--only "firestore:rules,functions,hosting"`, or it splits at the commas). The functions deploy enables the APIs it needs and registers the two blocking functions with Identity Platform.

Manage the scraper's bank and card logins from the Admin tab's Bank accounts section (add, change login, remove). Each change saves a new version of `BANK_CREDENTIALS` and destroys the older ones; the next scrape uses it. The list shows a masked login and the last scrape result; Show reveals one account's login for 30 seconds (each reveal is logged in the function's logs). A new account is verified only by its first scrape on the NAS (the cloud cannot log in to the banks, ADR-005).

Manage users from the dashboard's Admin tab (add, change role, disable or enable, delete); the Firebase Console's Users page works too. A disabled or deleted user's open session ends within an hour.

Local run: `npm run dev -w @finance-lab/dashboard` serves `http://localhost:5173` against the real project (`localhost` is an authorized Auth domain by default).

## Verified

* Dashboard sign-in (2026-12-20): an account pre-created with `firebase auth:import` (email, `emailVerified`, `role` claim, no provider) kept its UID and role when its owner first signed in with Google; Google was attached as its provider.
* Dashboard access and Admin tab (2026-12-20, tested by the user): admin signs in and manages users; a user added from the Admin tab signs in with Google; an unlisted Google account is refused and no account is created for it.
* Bank accounts in the Admin tab (2026-12-20, tested by the user): deployed with the functions running as `bank-accounts-fn` (Secret Accessor and Secret Version Manager on `BANK_CREDENTIALS`, Firebase Authentication Viewer on the project); `isracard_main` listed with a masked login.
* `recordBuild` skips builds without a trigger (2026-12-20): the two `firebase deploy` builds before the fix appear in the history without a version; deploys after it should add none.

* Local live scrape from the dev PC (`scraper-service/scripts/local-scrape.mjs`): 3 cards, purchases negative, so no `invertSign`.
* Cloud Run: secret and Firestore access work; Isracard navigation fails (IP block).
* NAS first run: `startDate` 60 days back, 3 accounts, 132 transactions upserted, 0 skipped.
* NAS second run: `startDate` = first run start − 14 days, 27 upserted, transaction count stayed 132 (IDs stable, no duplicates).
* Cloud Build with `cloudbuild.yaml`: test step passed, image pushed with `:<sha>` and `:latest`.
* `nas-update.sh` on the NAS (2026-12-17): run as root and through the cron line's minimal `PATH`; reported "nothing to do" (the running image matched `latest`); registry login removed from Docker's config afterwards. The swap and rollback paths are covered by `nas-update.test.sh` only so far.
* First real image swap by the 05:00 cron (2026-12-18): `sha256:4099…` → `sha256:dc7f…`, container came up on the new image without rollback; the next two daily runs reported "nothing to do". Docker's "password will be stored unencrypted" warning on login is expected: the script logs out right after the pull.
* First automatic scrape (2026-12-18 06:00): `status: ok`, 3 accounts, 27 upserted, `startDate` = previous run − 14 days. It ran on the 18th, not the 19th, which revealed the day-of-month quirk above.
* Scrape through the cron line (2026-12-17): `status: ok`, 3 accounts, 27 upserted, `startDate` = previous run − 14 days.

## Status

| # | Step | Status |
|---|---|---|
| 1 | Code: scraper service, normalization, Firestore persistence, scrape window, pending cleanup, mock tests | Done |
| 2 | GCP project, Firestore, Firebase link, `BANK_CREDENTIALS` secret | Done |
| 3 | Cloud Build trigger → Artifact Registry me-west1 | Done |
| 4 | Runtime service account and its three scoped grants | Done |
| 5 | Cloud Run deploy and test | Done (blocked by Isracard IP filtering; ADR-005) |
| 6 | NAS container running, two manual runs verified | Done |
| 7 | NAS cron schedule every 3 days | Done (06:00, days 3, 6, 9, …, 30); first automatic run verified 2026-12-18 |
| 8 | Turn off SSH on the NAS (or restrict it to the LAN) after setup | Done (2026-12-17); turn it on only for maintenance |
| 9 | Commit `scripts/local-scrape.mjs`, `.gitignore` (`.local/`) and these docs | Done (7f43d68) |
| 10 | GCP cleanup: delete the unused Cloud Run service `cashflow`, the auto-created Cloud Run trigger (if still present), the `gcr.io` repo in `us`, untagged image digests; add an Artifact Registry cleanup policy (keep ~3) | Done (2026-12-17): Cloud Run service, old trigger, `gcr.io` repo and old images deleted; cleanup policy added |
| 11 | NAS update script (login, pull a tag, recreate the container) | Done; installed as root-only (`700`) on the NAS |
| 11a | Auto-update: `scraper-service/cloudbuild.yaml` (test, then push `:<sha>` and `:latest`); NAS daily cron pulls `:latest`, recreates on change, rolls back if it fails to start | Done (daily 05:00); first real image swap verified 2026-12-18 |
| 12 | Budget alert (~$5/month) | Done (2026-12-17): `cashflow monthly`, ₪20, project `cashflow-517913` only, email at 50/90/100%, no spend cap |
| 13 | Scrape now / Scrape all and the schedule as Firestore commands the NAS container listens to (ADR-011) | Built 2026-12-21; push, deploy (`firestore:rules,functions,hosting`), NAS update and first test pending; then remove the NAS scrape cron line |
| 14 | Genkit categorization flows, web dashboard | Categorizer built, unit-tested and pushed (a0f1035; local CLI, ADR-007, `categorizer/README.md`); never run against real Gemini yet |
| 15 | Dashboard step 1: sign-in and sign-out on an empty app, allowlist blocking functions, `admin`/`viewer` roles, deny-all Firestore rules (ADR-008) | Done 2026-12-20: deployed (one blocking function, `refuseSignUp`); admin account pre-created with `firebase auth:import`, Google sign-in attached to it (same UID); admin, added user and stranger tests passed |
| 16 | Dashboard Admin tab: list users (invited / active / disabled), add, change role, disable or enable, delete through admin-only Functions | Done 2026-12-20, tested |
| 17 | System history in the Admin tab (`system_events`: builds via `recordBuild`, scraper starts and scrapes) and `IMAGE_VERSION` in the scraper image | Deployed 2026-12-20; build events verified (`7c4c7fa`). First start and scrape events expected 2026-12-21 05:00 and 06:00 |
| 18 | Bank accounts in the Admin tab: list (masked), show, add, change login, remove, through admin-only Functions running as `bank-accounts-fn` (ADR-010) | Deployed and tested by the user 2026-12-20 (`bank-accounts-fn` created with its three grants). First scrape of an account added from the tab expected 2026-12-21 06:00 |

## Next Steps (as of 2026-12-20)

Pick up here in a new session. The user runs anything that needs their Google sign-in, the NAS or the GCP Console, and pastes the output back.

1. **NAS runs:** verified 2026-12-20 (swap and first automatic scrape). Optionally glance at `run.log` (File Station → `cashflow-secrets`) after the next scrape on 2026-12-21 06:00.
2. **First real categorizer run** (one-time setup in `categorizer/README.md`: enable the Vertex AI API, install the Google Cloud CLI, `gcloud auth application-default login`, quota project). Then `npm run categorize -w categorizer -- --dry-run --limit 10` and review the categories. If Vertex rejects `gemini-4-hydrogen` (not in Genkit 1.45's model list), set `CATEGORIZER_MODEL=gemini-3.8-flash`.
3. **Save categories** for all existing transactions (run without `--dry-run`).
4. **Eval set:** hand-label ~50 real transactions, run the flow over them per model (Hydrogen vs `gemini-3.5-flash-lite`), compare accuracy. Genkit evals are the intended tool.
5. **Merchant rules and review inbox (ADR-009):** rename `ai` to `classification`; rules engine with tests; AI rule suggestions; `review_items`; then the dashboard Review tab (approve, edit, reject through admin-only Functions) and Firestore read rules with emulator tests.
6. **Automate** categorization after each scrape (options: a Function on a `scrape_state` write, or a command step), then the other tabs.

Pending verification: the comment-only edits to `nas-update.sh` / `nas-update.test.sh` were syntax-checked but the test was not run locally; Cloud Build runs it on push.

## Gotchas Learned

* On Windows the Firebase CLI turns `/` in predeploy commands into `\`, so `npm run build -w @finance-lab/functions` fails; the hooks use the folder names (`-w functions`, `-w dashboard`).
* The first functions deploy also needs a cleanup policy for the `gcf-artifacts` repo in me-west1 (set 2026-12-20: delete images older than 1 day, via `firebase functions:artifacts:setpolicy`); without it the deploy reports an error after the functions are created.
* Functions must import `functions/src/setup.ts` first: ES module imports run before the importing file's own code, so a `setGlobalOptions` call in `index.ts` came too late for functions defined in imported modules, and the first Admin tab deploy (2026-12-20) put them in us-central1. They were moved to me-west1; the `gcf-artifacts` repo left in us-central1 has a 1-day cleanup policy, so it empties itself.
* A test run sometimes fails every file at `describe` ("reading 'config'") right after files were edited, even with the module cache off; running it again passes, and it never happened in Cloud Build. Cause not found (no editor test runner is involved).
* `functions/` deploys alone (Cloud Build installs only its own `package.json`), so it must not depend on workspace packages; `gcp-build` is empty because `lib/` is compiled locally by the predeploy hook.

* The Docker build context must be the repo root (the Dockerfile copies the root lockfile and `shared/`).
* Image names must be lowercase; the default `gcr.io/<project>/github.com/<Owner>/...` name fails and also lands in the `us` multi-region.
* TypeScript 7's `tsc` cannot run on the Puppeteer image's Node 20, hence the two-stage Dockerfile.
* Console-created service account IDs derive from the display name (`cashflow-scraper-runtime`, not `scraper-runtime`).
* A Cloud Run service created as "continuously deploy from a repository" owns its own build trigger; create services from an existing image instead.
* Claude Code's safety check blocks commands that run `nas-update.sh` (it contains `docker rm`), so the user runs `nas-update.test.sh` locally when a local run is needed.
* Adding a new npm workspace: run a plain `npm install` first; `npm install -w <new>` before that fails with "Cannot read properties of null (reading 'location')".
* Genkit flows' inferred types reference Genkit's nested Zod copy, so `declaration: true` fails (TS2883); `categorizer/tsconfig.json` and `tsconfig.test.json` turn declarations off.
* Every test file failing at `describe` with "Cannot read properties of undefined (reading 'config')" (seen twice) came from Vitest's on-disk module cache (`fsModuleCache`, in `node_modules/.vitest-cache`) going stale; `--no-cache` does not cover it. `vitest.config.ts` now turns it off (a full run takes about 10s).
* The functions' Node version is set only by `engines.node` in `functions/package.json` (`firebase.json` has no `runtime`, so the two cannot disagree).
* From a0f1035 (2026-12-18) to the fix on 2026-12-20 every image build most likely failed: the Dockerfile ran the root `npm run build`, which also compiles `categorizer` (and later `functions`), whose files are not in the image (`TS5058`). Nothing reported it, and the NAS kept running the last image built before that. The Dockerfile now compiles only `shared` and `scraper-service`; build events in the Admin tab will surface such failures.
* The scraper's Dockerfile copies only the `shared` and `scraper-service` package files; `npm ci` still succeeds with the `categorizer` workspace missing and keeps Genkit out of the image (checked 2026-12-17).
