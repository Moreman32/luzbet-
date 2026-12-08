import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const file = path => readFile(new URL('../../' + path, import.meta.url), 'utf8');
test('batch 4 shop migration appends only shipped nonseasonal gags, preserving existing options on rerun', async () => {
  const db = new PGlite();
  try {
    await db.exec('create table public.shop_items(id text primary key, meta jsonb)');
    const meta = {other: {keep: true}, options: [
      {id: 'money-fan', label: 'Прежний гэг'},
      {id: 'server-hug', label: 'Существующая подпись'},
    ]};
    await db.query('insert into public.shop_items values ($1,$2),($3,$4)',
      ['svc-gag', meta, 'svc-other', {options: [], untouched: true}]);
    const sql = await file('supabase/migrations/20261208100001_shop_gag_options_batch_4.sql');
    await db.exec(sql);
    const {rows: [first]} = await db.query("select meta from public.shop_items where id='svc-gag'");
    assert.deepEqual(first.meta.other, meta.other);
    assert.deepEqual(first.meta.options.slice(0, 2), meta.options);
    const catalog = JSON.parse(await file('tv/gag-catalog.json'));
    const expected = catalog.filter(g => g.batch === 4 && !g.when.includes('season')).map(g => g.id).sort();
    assert.deepEqual(first.meta.options.slice(1).map(o => o.id).sort(), expected);
    assert.equal(new Set(first.meta.options.map(o => o.id)).size, first.meta.options.length);
    assert.ok(first.meta.options.slice(2).every(o => /[А-Яа-яЁё]/.test(o.label)));
    await db.exec(sql);
    const {rows: [second]} = await db.query("select meta from public.shop_items where id='svc-gag'");
    assert.deepEqual(second, first);
    const {rows: [other]} = await db.query("select meta from public.shop_items where id='svc-other'");
    assert.deepEqual(other.meta, {options: [], untouched: true});
  } finally {
    await db.close();
  }
});
