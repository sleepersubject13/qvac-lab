import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import assert from 'node:assert/strict';

test('CLI persists passages and resolves citations across processes with simulated SDK', t => {
    const cwd = mkdtempSync(join(tmpdir(), 'investigate-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    function run(...args: string[]) {
        return JSON.parse(execFileSync(process.execPath, [
            '--import', resolve('test/stub.mjs'), resolve('src/investigate.ts'), ...args,
        ], { cwd, encoding: 'utf8', env: { ...process.env, QVAC_JSON: '1' } }));
    }
    assert.equal(run('index', resolve('examples/checkout')).indexed, 5);
    const hits = run('search', '504').sources;
    assert.match(hits[0].text, /504/);
    const result = run('ask', '504');
    assert.deepEqual(result.sources, hits);
    assert.equal(result.answer, 'Timeout [1]');
});
