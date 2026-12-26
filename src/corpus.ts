import { readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Passage = { path: string; start: number; end: number; text: string };
export type Hit = Passage & { score: number };
export const prefix = 'title: none | text: ';
const profile = '0.27.0/EMBEDDINGGEMMA_300M_Q4_0/' + prefix;

export function split(path: string, body: string): Passage[] {
    const result: Passage[] = [];
    let text = '', start = 1, end = 1;
    function flush() {
        if (text.trim()) result.push({ path, start, end, text });
        text = '';
    }
    for (const [i, line] of body.split(/\r?\n/).entries()) {
        if (!line.trim()) { flush(); continue; }
        if (Buffer.byteLength(text + '\n' + line) > 384) flush();
        for (const char of line) {
            if (Buffer.byteLength(text + char) > 384) flush();
            if (!text) start = i + 1;
            else if (end !== i + 1) text += '\n';
            end = i + 1;
            text += char;
        }
    }
    flush();
    return result;
}

export function collect(root: string): Passage[] {
    const passages: Passage[] = [];
    let bytes = 0;
    function visit(dir: string) {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const name = entry.name;
            if (name.startsWith('.') || entry.isSymbolicLink() ||
                ['node_modules', 'dist', 'build', 'coverage', 'vendor'].includes(name)) continue;
            const file = join(dir, name);
            if (entry.isDirectory()) { visit(file); continue; }
            if (!entry.isFile() || !/\.(md|txt|log|ts|js|py|cpp|dart|tsx|jsx)$/i.test(name)) continue;
            const size = lstatSync(file).size;
            bytes += size;
            if (size > 512 * 1024 || bytes > 4 * 1024 ** 2)
                throw Error('Limit exceeded: 512 KiB per file, 4 MiB total');
            const body = readFileSync(file, 'utf8');
            if (body.includes('\0')) continue;
            for (const part of split(relative(root, file), body)) {
                passages.push(part);
                if (passages.length > 5000) throw Error('Limit exceeded: 5000 passages');
            }
        }
    }
    if (!lstatSync(root).isDirectory()) throw Error('Choose a directory, not a symlink');
    visit(root);
    if (!passages.length) throw Error('No supported text found');
    return passages;
}

function unit(v: number[]) {
    const norm = Math.hypot(...v);
    if (!Number.isFinite(norm) || !norm) throw Error('Invalid embedding');
    return v.map(x => x / norm);
}

export function replace(db: DatabaseSync, rows: Passage[], vectors: number[][]) {
    if (!rows.length || rows.length !== vectors.length) throw Error('Incomplete index');
    db.exec('BEGIN IMMEDIATE');
    try {
        db.exec('DROP TABLE IF EXISTS passages; CREATE TABLE passages(path TEXT, start INT, end INT, text TEXT, profile TEXT, vector TEXT)');
        const insert = db.prepare('INSERT INTO passages VALUES(?,?,?,?,?,?)');
        rows.forEach(({ path, start, end, text }, i) => {
            if (vectors[i].length !== vectors[0].length) throw Error('Mixed dimensions');
            insert.run(path, start, end, text, profile, JSON.stringify(unit(vectors[i])));
        });
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

export function search(db: DatabaseSync, vector: number[]): Hit[] {
    const query = unit(vector);
    const hits: Hit[] = [];
    for (const row of db.prepare('SELECT * FROM passages').iterate()) {
        const { profile: stored, vector, ...part } = row;
        const v: number[] = JSON.parse(String(vector));
        if (stored !== profile || query.length !== v.length) throw Error('Incompatible index. Rebuild it.');
        const score = query.reduce((sum, x, i) => sum + x * v[i], 0);
        if (!Number.isFinite(score)) throw Error('Corrupt index');
        hits.push({ ...part as Passage, score });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function cited(answer: string, count: number) {
    const refs = [...answer.matchAll(/\[(.*?)\]/g)];
    return refs.length && refs.every(m => /^[1-3]$/.test(m[1]) && Number(m[1]) <= count)
        ? answer.trim() : 'Insufficient cited evidence. Review the passages below.';
}
