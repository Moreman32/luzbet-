# LuzBet Universe 1.0

[TV Master Spec](../TV-MASTER-SPEC.md) · [TV Roadmap](../ROADMAP.md) · [Broadcast Engine](BROADCAST-ENGINE.md)

Этап 14: обычная новость показывается целиком 10–15 минут. Офисный запуск упрощён: один вход на /tv/?office=1, автоматическое подключение и бесплатный эфир одной кнопкой. Backend развёрнут; платный AI и автоматическая AI-публикация выключены. Статусы реализации и проверки — в Master Spec/Roadmap.


Director Control Center: `/tv/admin/`. Also linked from the existing LuzBet back office.

## Access and privacy

The editor reuses the existing `luzbet2-auth` session, login API, staff roles and MFA UI. The server's `private.require_staff('admin')` is authoritative on every operation. No replacement account system, extra admin credentials or role grants are introduced.

`POST /functions/v1/tv-universe` verifies the Supabase Auth user, then calls `rpc_tv_universe` using the caller's JWT, never service_role. SQL checks active profile, admin/owner role and the existing MFA policy. Direct table privileges are revoked from anon/authenticated and every Universe table has RLS enabled with no permissive policy. Responses use no-store. Unauthorized and expired sessions clear the editor; private data is never persisted in localStorage, sessionStorage or a static fixture.

The owner-provided corporate roster, organizational structure and editorial notes were imported directly into the protected database, separately from Git migrations. Personal observations require editorial approval. Corporate mentions, gameplay permission and per-person mention enablement are separate switches and initially disabled. Gameplay permission is also intersected with existing tv_participant_consent. Profiles remain unlinked until an editor verifies and selects a profile manually. Universe never creates gaming accounts or changes a wallet.

Visibility controls eligibility for Context Builder; even `public_fiction` records are accessible through an authenticated administrator API only. No Universe data endpoint is exposed to the public TV. Fictional material may be previewed for a public audience, but this release does not add automatic broadcast or AI generation.

## Data model

`tv_universe_nodes` provides stable IDs, kind, text, aliases, tags, version, timestamps, provenance, classification, approval, status and visibility for the editorial entity catalog. Type-specific descriptive metadata uses bounded JSON objects. Employees, profiles, teams, lead/PM assignments, memberships and inter-entity links are normalized into dedicated FK-backed tables. Characters, organizations, facts, memes, lore, formats, rules, arcs and prompt versions share the catalog rather than duplicate the same editorial metadata across many tables.

Other tables store content weights, validated settings, story memory, normalized joke fingerprints, mention history and the append-only editor audit. Schema migration filenames match the versions applied through Supabase. Fiction catalog seeds contain no real employee biographies. Private imports are intentionally absent from this repository; structural migrations do not restore a private roster on a new project.

Mutations use an allowlisted RPC action, optimistic node/settings versions and database transactions. Archive and block replace deletion. Profile FKs are optional and unique. Lead/PM assignments update team memberships transactionally. Developer transfer is saved with the employee edit. Changes to nodes and related records are audited. Revisions are available in the journal; this version does not offer one-click rollback of a revision.

## Editor functions

- Employees: name/alias search, team/role filters, create/edit/archive, manual gaming-profile links, independent permissions, notes and related facts.
- Structure: department head, teams, leads, PMs, developers and analysts; edit assignments and move developers.
- Characters/organizations: editable catalogs, affiliations and other links, abbreviations, humor notes and archival.
- Materials: facts versus observations versus fiction, tags, subject links, approval, archive and permanent joke blocks.
- Humor: editable relative category weights, joke pause, mention window/limit, similarity threshold, context budget, editorial rules and forbidden/allowed topic guidance as rule records. Topic guidance is supplied to the context; it is not a semantic moderation classifier.
- Formats: duration, weight, topics, examples and existing Visual Engine program/studio/pose selectors. Server constraints validate actual supported resources.
- Memory: manually record an already-used story, check jokes and mentions, inspect recent stories/jokes, block reuse, archive and edit ongoing arc states. List views currently show the latest 200 stories and jokes and latest 100 audit entries; enforcement checks the full stored history.
- Context Preview: format, category, audience, topic, style, character selection, optional employees, Event Engine event/editorial queue item, byte limit, inclusion reasons and structured JSON.

## Editorial memory and Context Builder

Jokes are normalized deterministically (case, punctuation and spacing), fingerprinted and compared by distinct-word overlap. Default cooldown is 30 days; the default near-repeat threshold is 0.7, with at least four shared words except exact matches. Blocked jokes stay blocked beyond the cooldown; blocked meme catalog entries also reject reuse. Concurrent story recording is serialized and a request UUID prevents double recording.

Employee mentions require active/approved identity, corporate permission, enabled mentions and a remaining rolling-window allowance. Recording also detects known full names and aliases in text, so omitted tags cannot bypass the known-name checks. This is deterministic matching, not full Russian morphological analysis or semantic recognition. Editors remain responsible for indirect references and unregistered nicknames.

Context Builder selects only approved, active, audience-eligible material. Independent absurd topics never include employees or corporate facts. Public contexts exclude employees/teams and internal facts. Personal context requires explicit employee selection and permissions, and avoids naming unselected team leads. Linked facts are included only when all their employee subjects are permitted. Drafts and revoked identities are excluded. Applicable characters, fictional organizations, unused approved materials, rules and open arcs are selected with relevance explanations.

Context is bounded by UTF-8 JSON bytes and removes complete entries to fit; it never slices malformed JSON. The token count is an estimate, not provider billing. Event links reuse `tv_events`/`tv_editorial_items`; raw event payloads, individual financial outcomes and participant identities are not passed to this interface. Actual game facts and future satirical interpretations are separate fields. Recent jokes involving unselected employees are excluded.

`_shared/tv-editorial-contract.ts` defines provider-independent script, prompt-version, explicit-budget, usage and quality-review interfaces. AI Lab 1.0 now reuses this registry and contract for explicitly authorized manual generations. See [AI Lab operations](AI-LAB.md). Automatic generation/publication and embeddings remain disabled.

## Validation and local development

Run `node --test tests/universe/*.test.mjs tests/tv/*.test.mjs`.

Run `tests/universe/regression.sql` as a project owner in a single transaction. It checks RLS/grants, non-admin/MFA denial, private seed consistency, create/edit/archive, duplicate aliases, versions, memberships, permissions/revocation, exact and near repeats, permanent blocks, mention limits, settings, bounded/public/absurd contexts and audit. It rolls back every test write. Do not split or omit the rollback.

`python3 tests/universe/preview-server.py` serves explicitly fictional UI fixtures at `http://127.0.0.1:4175/tv/admin/`. This is a localhost-only layout/form test, not an authorization test or production server. For real read/auth behavior, serve the repository normally and use your existing admin account and MFA.

Browser QA covered desktop/mobile layout, employee creation and confirmation, organization edits and context preview on synthetic data; real SQL permission/data checks were run against the protected project. A full production browser session with the owner's real MFA was not available to the agent. Existing TV analytics tests pass, and TV engines/gameplay code were not modified.

## Автоматическая редакция 1.0

Раздел «Редакция» использует существующие Universe и AI Lab. См. [EDITORIAL-ENGINE.md](EDITORIAL-ENGINE.md): бесплатный тест, MySQL Humor Pack, режимы, бюджет, cron, API и ограничения Broadcast Engine 2.0.
