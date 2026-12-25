import { readFile, stat, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
    createVectorIndex,
    VectorIndexStorage,
    close,
} from '@qvac/sdk';

const source = JSON.parse(
    await readFile(new URL('../data/index.json', import.meta.url), 'utf8'),
) as {
    dimensions: number;
    entries: { vector: number[] }[];
};

const vectors = source.entries.map(({ vector }) => {
    const norm = Math.sqrt(vector.reduce((s, x) => s + x * x, 0));
    return vector.map(x => x / norm);
});

const results = [];

await mkdir(new URL('../data/bench/', import.meta.url), { recursive: true });

try {
    for (const [name, storage] of [
        ['F32', VectorIndexStorage.F32],
        ['Q4', VectorIndexStorage.TURBOVEC_Q4],
    ] as const) {
        for (const count of [6, 100, 1000]) {
            const index = await createVectorIndex({
                dim: source.dimensions,
                storage,
            });

            try {
                for (let start = 0; start < count; start += 100) {
                    const size = Math.min(100, count - start);
                    const ids = Array.from(
                        { length: size }, (_, i) => String(start + i + 1),
                    );
                    const batch = ids.map((_, i) => vectors[(start + i) % vectors.length]!);

                    await index.add({ ids, vectors: batch });
                }

                const { path } = await index.write({
                    path: fileURLToPath(new URL(
                        `../data/bench/${name}-${count}.qvi`, import.meta.url,
                    )),
                });

                const { size } = await stat(path);

                results.push({
                    storage: name,
                    count,
                    bytes: size,
                    KiB: (size / 1024).toFixed(2),
                    bytesPerVector: (size / count).toFixed(2),
                });
            } finally {
                await index.dispose();
            }
        }
    }

    console.table(results);
} finally {
    await close();
}