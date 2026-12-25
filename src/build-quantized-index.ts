import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
    createVectorIndex,
    VectorIndexStorage,
    close,
} from '@qvac/sdk';

type IndexEntry = {
    id: string;
    text: string;
    vector: number[];
};

const source = JSON.parse(
    await readFile(new URL('../data/index.json', import.meta.url), 'utf8'),
) as {
    dimensions: number;
    entries: IndexEntry[];
};

function normalize(vector: number[]): number[] {
    const norm = Math.sqrt(
        vector.reduce((sum, x) => sum + x * x, 0),
    );

    if (norm === 0) {
        throw new Error('Cannot normalize a zero vector');
    }

    return vector.map(x => x / norm);
}

try {
    const index = await createVectorIndex({
        dim: source.dimensions,
        storage: VectorIndexStorage.TURBOVEC_Q4,
    });

    try {
        await index.add({
            ids: source.entries.map(entry => entry.id.slice(1)),
            vectors: source.entries.map(entry => normalize(entry.vector)),
        });

        const { path } = await index.write({
            path: fileURLToPath(
                new URL('../data/incidents-q4.qvi', import.meta.url)
            ),
        });

        console.log('Indexed vectors:', index.length);
        console.log('Dimensions:', index.dim);
        console.log('Saved index:', path);
    } finally {
        await index.dispose();
    }
} finally {
    await close();
}