import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collect, split, replace, search, cited } from '../src/corpus.ts';

test('CRLF, blank lines and long unicode preserve line references', () => {
    const line = '🔥'.repeat(200);
    const parts = split('a', 'one\r\ntwo\r\n\r\n' + line);
    assert.deepEqual(parts[0], { path: 'a', start: 1, end: 2, text: 'one\ntwo' });
    assert.equal(parts.slice(1).map(p => p.text).join(''), line);
    assert.ok(parts.slice(1).every(p => p.start === 4 && p.end === 4 && Buffer.byteLength(p.text) <= 384));
});

test('ignore hidden, binary and linked files', t => {
    const root = mkdtempSync(join(tmpdir(), 'lab-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    writeFileSync(join(root, '.secret.md'), 'hidden');
    writeFileSync(join(root, 'bad.log'), 'a\0b');
    symlinkSync('.secret.md', join(root, 'link.md'));
    assert.throws(() => collect(root), /No supported/);
    writeFileSync(join(root, 'ok.ts'), 'visible');
    assert.equal(collect(root).length, 1);
});

test('synthetic checkout includes source, incident, logs and unrelated build', () => {
    assert.equal(collect('examples/checkout').length, 5);
});

test('SQLite ranks by cosine, preserves provenance and rolls back failed replacements', t => {
    const db = new DatabaseSync(':memory:');
    t.after(() => db.close());
    const rows = split('x.md', 'build\n\ncharge');
    replace(db, rows, [[100, 1], [0, 1]]);
    assert.throws(() => replace(db, rows, [[1, 0], [0, 0]]), /Invalid/);
    assert.throws(() => search(db, [1]), /Incompatible/);
    assert.deepEqual(search(db, [0, 2])[0], { ...rows[1], score: 1 });
    replace(db, rows.slice(0, 1), [[1, 1]]);
    assert.equal(search(db, [1, 0]).length, 1);
});

test('missing or out-of-range references trigger a fallback', () => {
    assert.equal(cited('Timeout [1]', 1), 'Timeout [1]');
    for (const answer of ['Timeout', 'Timeout [2]', 'Timeout [1] [99]'])
        assert.match(cited(answer, 1), /Insufficient/);
});
