import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
    loadModel,
    unloadModel,
    embed,
    loadVectorIndex,
    close,
    EMBEDDINGGEMMA_300M_Q4_0,
} from '@qvac/sdk';

const reports = JSON.parse(
    await readFile(new URL('../data/incidents.json', import.meta.url), 'utf8'),
) as { id: string; text: string }[];

const documents = new Map(
    reports.map(report => [report.id, report.text]),
);

function normalize(vector: number[]): number[] {
    const norm = Math.sqrt(
        vector.reduce((sum, x) => sum + x * x, 0),
    );
    if (norm === 0) throw new Error('Zero vector');
    return vector.map(x => x / norm);
}

try {
    const modelId = await loadModel({
        modelSrc: EMBEDDINGGEMMA_300M_Q4_0,
        modelType: 'embeddings',
        modelFitPolicy: 'refuse',
        modelConfig: {
            device: 'cpu',
            gpuLayers: 0,
            ctxSize: 2048,
        },
    });

    try {
        const index = await loadVectorIndex({
            path: fileURLToPath(
                new URL(
                    `../data/${process.argv[2] ?? 'incidents.qvi'}`,
                    import.meta.url,
                )
            ),
        });

        try {
            const query = 'Why does my server keep dying?';

            const { embedding } = await embed({
                modelId,
                input: `task: search result | query: ${query}`,
            });

            const hits = await index.search({
                query: normalize(embedding),
                k: 3,
            });

            console.table(hits.map(hit => ({
                id: `D${hit.id}`,
                text: documents.get(`D${hit.id}`),
                score: hit.score,
            })));
        } finally {
            await index.dispose();
        }
    } finally {
        await unloadModel({ modelId, clearStorage: false });
    }
} finally {
    await close();
}