import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const runtime = process.env.SHOP_PGLITE_DIR;
if (!runtime) throw Error("Set SHOP_PGLITE_DIR to a PGlite 0.6 package directory with pgcrypto.");
const fromRuntime = (path) => import(pathToFileURL(join(runtime, "dist", path)).href);
const { PGlite } = await fromRuntime("index.js");
const { citext } = await fromRuntime("contrib/citext.js");
const { pgcrypto } = await fromRuntime("contrib/pgcrypto.js");
const db = new PGlite({ extensions: { citext, pgcrypto } });
const file = (path) => readFile(new URL("../../" + path, import.meta.url), "utf8");
const migrations = new URL("../../supabase/migrations/", import.meta.url);
const enumMigration = "20261208090000_shop_enum.sql";
const shopMigration = "20261208090100_shop.sql";
const migration = (name) => readFile(new URL(name, migrations), "utf8");

try {
  await db.exec(await file("tests/local/bootstrap_supabase_like.sql"));
  // Sandbox substitutes only for Supabase platform services and tables created outside Git.
  await db.exec(`
    create function cron.unschedule(text) returns boolean language sql as $$select true$$;
    alter table cron.job add column jobname text;
    create table cron.job_run_details(jobid bigint, runid bigint, start_time timestamptz, end_time timestamptz, status text, return_message text);
    create table auth.sessions(id uuid primary key, user_id uuid, not_after timestamptz);
    create table public.advent_2026_gifts(user_id uuid, day date, title text, description text);
    create table public.advent_2026_openings(user_id uuid, day date);
    create table public.advent_2026_members(user_id uuid, name text);
    create schema backup_20261201;
    create table backup_20261201.advent_2026_gifts(title text, description text);
    create schema vault;
    create table vault.decrypted_secrets(name text, decrypted_secret text);
    create function vault.create_secret(text,text,text default '') returns uuid language sql as
      $$insert into vault.decrypted_secrets values($2,$1) returning gen_random_uuid()$$;
    create schema net;
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}',
      timeout_milliseconds int default 1000) returns bigint language sql as $$select 1::bigint$$;
    create publication supabase_realtime;
  `);
  for (const name of (await readdir(migrations)).filter((name) => name.endsWith(".sql") && name < enumMigration).sort()) {
    // The Saturday-only host-bet function was deployed outside Git. The regular
    // host-bet function, ledger and broadcast scheduler are applied and exercised.
    if (name === "20261205080000_tv_saturday_special_net.sql") continue;
    if (name === "20261128140628_tv_dashboard_v2.sql") {
      await db.exec(`
        create schema if not exists legacy_20260925;
        create table if not exists legacy_20260925.casino_events(
          id bigint, round_id text, code text, meta jsonb, event_type text, game text, created_at timestamptz);
        create table if not exists legacy_20260925.participants(id bigint, code text);
      `);
    }
    let sql = await migration(name);
    if (name === "20261203151000_tv_hostbet_round_id.sql")
      sql = sql.replace(", 'private.tv_hostbet_special(timestamptz)'::regprocedure", "");
    try { await db.exec(sql); }
    catch (error) { throw new Error(name + ": " + error.message, { cause: error }); }
  }
  await db.exec(await migration(enumMigration));
  await db.exec("begin");
  try {
    await db.exec(await migration(shopMigration));
    await db.exec(await file("tests/shop/database.sql"));
  } finally {
    await db.exec("rollback");
  }
  const { rows } = await db.query("select to_regclass('public.shop_items') is null as rolled_back");
  assert.equal(rows[0].rolled_back, true);
  console.log("Shop SQL checks passed. The shop schema and all test data were rolled back.");
} catch (error) {
  console.error(error.message, error.where || error.cause?.where || "", error.detail || error.cause?.detail || "");
  process.exitCode = 1;
} finally {
  await db.close();
}
