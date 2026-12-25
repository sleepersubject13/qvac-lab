import { readFile, writeFile } from 'node:fs/promises';
import {
    loadModel,
    embedBatch,
    unloadModel,
    close,
    EMBEDDINGGEMMA_300M_Q4_0,
} from '@qvac/sdk';

type Report = {
    id: string;
    text: string;
};

const reports = JSON.parse(
    await readFile(new URL('../data/incidents.json', import.meta.url), 'utf8')
) as Report[];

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
    const { embedding: vectors } = await embedBatch({
        modelId,
        inputs: reports.map(report => `title: none | text: ${report.text}`),
    });

    const entries = reports.map((report, i) => {
        const vector = vectors[i];
        if (!vector) throw new Error(`Missing vector for ${report.id}`);

        return { ...report, vector };
    });

    const index = {
        model: 'EMBEDDINGGEMMA_300M_Q4_0',
        sdkVersion: '0.27.0',
        documentPrefix: 'title: none | text: ',
        dimensions: vectors[0]?.length,
        createdAt: new Date().toISOString(),
        entries,
    };

    await writeFile(
        new URL('../data/index.json', import.meta.url),
        JSON.stringify(index, null, 2),
    );

    console.log(`Indexed ${entries.length} reports`);
    console.log(`Dimensions: ${index.dimensions}`);
} finally {
    try {
        await unloadModel({ modelId, clearStorage: false });
    } finally {
        await close();
    }
}