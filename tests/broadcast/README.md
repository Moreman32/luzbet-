# Broadcast verification

`npm ci --ignore-scripts` installs pinned dev dependencies. Production browser has no new npm runtime dependency.

```sh
npm test
npm run test:broadcast:db
python3 -m http.server 4173 --bind 127.0.0.1
# in another shell, with Chrome installed:
npm run test:broadcast:visual
npm run test:broadcast:integration
npm run test:broadcast:admin
npm run test:broadcast:login
```

PGlite executes real PostgreSQL SQL: the actual new migration and old reserve/ack function. Its outer Universe, staff/MFA, quote/fallback, statistics, crypto and cron boundaries are fixtures. It does not validate hosted Supabase auth, pg_cron dispatch, real SHA-256, original fallback selection or real concurrency across independent PostgreSQL connections. Override `PGLITE_MODULE`/`TV_PLAYWRIGHT_MODULE` to use an already installed test runtime; default is the pinned local package. QA outputs default to `/private/tmp/luzbet-tv-qa`, overridden by `TV_QA_OUTPUT`.

Results on 29 November 2026: **43 JS tests + 17 PostgreSQL checks plus a separate rollback test (parent test included), all passing**. Chrome: 50 library texts at each Full HD/4K resolution, synthetic breaking/resume, dashboard KPI layout, no page errors. A separate actual **120.099-second** browser smoke kept the full caption visible, had no continuous mouth animation after intro, no page errors, and no network calls per blink. That run used synthetic broadcast preview and unavailable remote statistics. A separate local SQL + Chrome integration also passed: two device credentials share one reservation; news and Breaking survive reload; resume preserves remaining time; offline/online recovery and device revocation clear the screen correctly. External authorization/editorial boundaries remain fixtures. The actual admin module also passed a local SQL-backed browser test: owner free opt-in, device creation, duration saving and stop, without page errors. Snapshot evidence is in `evidence/`; it documents those runs and does not replace rerunning acceptance against a deployed release. No production funds, AI calls or broadcast memory were used.

## Requested acceptance matrix

Local = isolated PostgreSQL/model/browser evidence. Pending hosted = implementation exists but full cloud/device acceptance has not run. Planned = requirement remains incomplete. The test count is not a claim that all 45 scenarios have passed in production.

| # | Scenario | Evidence / remaining work |
|---|---|---|
| 1 | No AI keys | Local disabled-channel startup; synthetic browser; hosted pending |
| 2 | Free library episode | All 50 scripts validated/layout-tested; actual hosted editorial fallback passed |
| 3 | 10–15-minute hold | Model/deadlines and PostgreSQL duration; 120-second real smoke, full real 15 minutes pending |
| 4 | Full text always visible | Chrome both sizes/all 50 + smoke |
| 5 | Blink | Frame model, aligned resources; browser animation code; physical TV pending |
| 6 | Poses | Compatible micro movements; newspaper/full-body variants planned |
| 7 | No permanent mouth | Model + real smoke |
| 8 | Dashboard transition | PostgreSQL + accelerated Chrome |
| 9 | Dashboard pages | Model, preserved fractional page, existing pagination regression; hosted pending |
| 10 | Next episode | SQL selects shared ready queue; real hosted editorial reserve/ack passed |
| 11 | Breaking during news | PostgreSQL + accelerated Chrome |
| 12 | Breaking during dashboard | SQL branch and generic saved frame; specific full browser acceptance pending |
| 13 | Correct remaining time | PostgreSQL exact seconds and page offset, synthetic browser |
| 14 | Several urgent events | PostgreSQL prevents nested interruption; advanced merging planned |
| 15 | Duplicate protection | Existing contract + one shared material + idempotent command tests |
| 16 | Reload during news | Repeated snapshot preserves ID; Chrome reload against local SQL passed; actual hosted state recovery RPC passed |
| 17 | Reload during breaking | Persistent current/suspended state; Chrome reload against local SQL passed; hosted pending |
| 18 | Lease expires during hold | PostgreSQL quarantine, no memory/requeue |
| 19 | Idempotent ack | Old actual writer + single memory assertion; real hosted regression passed |
| 20 | Multiple TVs | Shared reservation locally; two browser contexts with separate credentials passed locally; independent cloud connections/physical TVs pending |
| 21 | Device revoked | PostgreSQL denies token; browser clearing paths; hosted pending |
| 22 | Authorization expiry | Server expiry predicate/old office regression; real expired session pending |
| 23 | Offline | Dashboard privacy regression; fallback screen in browser; local browser+SQL passed; physical/cloud acceptance pending |
| 24 | Network restoration | online/visibility/server-state code; Chrome+local SQL recovery passed; cloud acceptance pending |
| 25 | No ready stories | Safe dashboard branch; complete cloud run pending |
| 26 | Reserves exhausted | Existing fallback boundary stub returns exhausted; real 50-material cloud exhaustion pending |
| 27 | Zero budget | No provider calls in scheduler; existing editorial tests; hosted free fallback/ack passed; no paid API calls |
| 28 | Emergency stop | PostgreSQL stop + empty snapshot; AI generation stop remains existing editorial control |
| 29 | Manual switching | PostgreSQL dashboard/pause/resume commands; selected queue UI code |
| 30 | Extend current show | Server bounded command; full browser acceptance pending |
| 31 | Work schedule | PostgreSQL windows |
| 32 | Timezone / DST | PostgreSQL summer/winter assertions |
| 33 | Weekends | PostgreSQL ISO weekdays and date exceptions |
| 34 | Full HD | Chrome 1920×1080 |
| 35 | 4K | Chrome 3840×2160 |
| 36 | No cut-off text | 50 library texts each resolution; runtime geometry guard |
| 37 | Long run | Only 120.099 real seconds; work-day/multiday pending |
| 38 | Public safety | RLS/REVOKE/token stripping, nonpersonal-only gate; hosted negative HTTP checks passed |
| 39 | Office safety | Device RLS/revocation + old office-cache regression; real permissions/MFA pending |
| 40 | Dry run isolated | Preview uses no broadcast RPC/AI/memory; synthetic browser |
| 41 | Universe compatibility | Existing model/library regressions; real permission/version integration pending |
| 42 | AI Lab compatibility | Existing adapter/cost/validation regressions; current hosted regression pending |
| 43 | Editorial compatibility | Actual old reserve/ack in PostgreSQL; original fallback/consent boundaries pending |
| 44 | Dashboard compatibility | Existing private-cache/pagination tests + new browser layout |
| 45 | Replay compatibility | PostgreSQL stable device slot and access recheck; browser/hosted private replay pending |

## Hosted release verification

After explicit owner authorization, the migration and tv-broadcast v1 were deployed. `hosted.sql` ran successfully against real Editorial/Universe/fallback contracts with all writes rolled back: actual free reserve, renew/fence, breaking/resume, one global memory write, idempotent ack, automatic enrollment, MFA/RLS, Auth session expiration and revoked-device rejection. No AI dispatcher or gameplay/ledger mutation is invoked. `hosted-http.mjs` checks anonymous/forged admin/connect and invalid device rejection using only the public configuration.

The new `login.mjs` browser test covers one login, automatic device enrollment, limited credential exchange with no admin JWT left in kiosk storage, reload without another login, no duplicate device and re-login on expired Auth session. The local Auth HTTP endpoint is a fixture; hosted SQL tests use the actual DB policies. Real user browser MFA and physical TV soak are not claimed.

Paid automation and editorial automatic publication remain off with zero budgets. Free mode selects only source=fallback after the owner's explicit button. Nonessential additions no longer block launch, per the owner's updated instructions. Main controls and automatic registration are the supported user flow; the original manual-token flow is no longer required.

Supabase advisors add the expected five deny-all RLS tables and two authenticated SECURITY DEFINER RPCs. TV functions use fixed search_path; roles/MFA/office scope are checked inside the RPC. Direct table access remains revoked. See [RPC-only RLS explanation](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) and [SECURITY DEFINER lint](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). Pre-existing legacy search_path/password warnings are unchanged.
