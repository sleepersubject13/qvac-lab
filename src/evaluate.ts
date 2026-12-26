import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import type { Hit } from './corpus.ts';

const cases: [string, string[]][] = [
    ['Where is the idempotency key generated?', ['client.ts:1']],
    ['Which keys settled for order 17?', ['gateway.txt:1']],
    ['Why might order 17 have been charged twice?',
        ['gateway.txt:1', 'client.ts:1', 'incident.md:1']],
    ['How should pending payments be reconciled?', ['incident.md:4']],
    ['How long did the provider delay responses?', ['incident.md:1']],
    ['What restored the staging build?', ['deploy.md:1']],
    ['Why did the database reject connections?', ['pool.md:1']],
    ['What resolved the API outage?', ['pool.md:1']],
    ['Who approved the release?', []],
    ['What was the amount charged for order 17?', []],
];

type Output = { sources: Hit[], answer?: string, status: string, retrievalMs: number };
const cwd = mkdtempSync(resolve(tmpdir(), 'qvac-eval-'));
const mode = process.argv.includes('--answers') ? 'ask' : 'search';
function cli(command: string, input: string): Output {
    const stdout = execFileSync(process.execPath,
        [resolve('src/investigate.ts'), command, input], {
        cwd, encoding: 'utf8', env: { ...process.env, QVAC_JSON: '1' },
        stdio: ['ignore', 'pipe', 'inherit'],
    });
    return JSON.parse(stdout.trim().split('\n').at(-1)!);
}

try {
    const docs = resolve(cwd, 'docs');
    cpSync('examples/checkout', docs, { recursive: true });
    writeFileSync(resolve(docs, 'pool.md'),
        'A separate API outage occurred when leaked connections exhausted the database pool. The database rejected new connections. Releasing connections in a finally block resolved the API outage.');
    cli('index', docs);
    const rows = cases.map(([question, expected], i) => {
        console.error(i + 1, '/', cases.length, question);
        const result = cli(mode, question);
        const keys = result.sources.map(s => s.path + ':' + s.start);
        const rank = keys.findIndex(k => expected.includes(k)) + 1;
        const refs = Array.from(result.answer?.matchAll(/\[(\d+)\]/g) ?? [],
            m => keys[Number(m[1]) - 1]);
        return {
            question, expected, ...result, rank, refs,
            allFound: expected.every(k => keys.includes(k)),
            relevantRefs: refs.length > 0 && refs.every(k => expected.includes(k))
        };
    });
    const known = rows.filter(r => r.expected.length);
    const unknown = rows.filter(r => !r.expected.length);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const summary = {
        mode, answerable: known.length, unanswerable: unknown.length,
        hit1: mean(known.map(r => Number(r.rank === 1))),
        hit3: mean(known.map(r => Number(r.rank > 0))),
        mrr3: mean(known.map(r => r.rank ? 1 / r.rank : 0)),
        allEvidence3: mean(known.map(r => Number(r.allFound))),
        meanRetrievalMs: mean(rows.map(r => r.retrievalMs)),
        ...(mode === 'ask' && {
            citedRate: mean(known.map(r => Number(r.status === 'cited'))),
            relevantCitationRate: mean(known.map(r => Number(r.relevantRefs))),
            abstentionRate: mean(unknown.map(r => Number(r.status === 'unknown'))),
        }),
    };
    mkdirSync('.qvac', { recursive: true });
    const file = '.qvac/evaluation-' + mode + '.json';
    writeFileSync(file, JSON.stringify({ summary, rows }, null, 2));
    console.table(summary);
    console.log(file);
} finally {
    rmSync(cwd, { recursive: true, force: true });
}
