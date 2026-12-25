import {
    loadModel,
    unloadModel,
    embed,
    embedBatch,
    completion,
    close,
    EMBEDDINGGEMMA_300M_Q4_0,
    QWEN3_600M_INST_Q4,
} from '@qvac/sdk';

function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
        throw new Error('Vector dimensions must match');
    }

    let dot = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
        const x = a[i]!;
        const y = b[i]!;

        dot += x * y;
        normA += x * x;
        normB += y * y;
    }

    if (normA === 0 || normB === 0) {
        throw new Error('Cannot compare zero vectors');
    }

    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const documents = [
    'The Node.js process was terminated after exceeding the memory limit.',
    'The application failed to authenticate with the database.',
    'The deployment was delayed by a failing integration test.',
    'The Node.js process became unresponsive after exhausting the database connection pool.',
    'The database connection timed out despite successful authentication.',
    'The deployment was delayed because the build server was unavailable.',
];

async function retrieve(query: string, k: number) {
    const modelId = await loadModel({
        modelSrc: EMBEDDINGGEMMA_300M_Q4_0,
        modelType: 'embeddings',
        modelFitPolicy: 'refuse',
        modelConfig: {
            device: 'cpu',
            gpuLayers: 0,
            ctxSize: 2048,
        },
        onProgress(progress) {
            console.log(`Downloading embedding model [${progress.percentage}%]`);
        }
    });

    try {
        const { embedding: vectors } = await embedBatch({
            modelId,
            inputs: documents.map(doc => `title: none | text: ${doc}`),
        });

        const { embedding: queryVector } = await embed({
            modelId,
            input: `task: search result | query: ${query}`,
        });

        return vectors.map((vector, index) => ({
            id: `D${index + 1}`,
            text: documents[index]!,
            score: cosineSimilarity(queryVector, vector),
        }))
            .sort((a, b) => b.score - a.score)
            .slice(0, k);
    } finally {
        await unloadModel({ modelId, clearStorage: false });
    }
}

async function generateAnswer(query: string, evidence: string) {
    const modelId = await loadModel({
        modelSrc: QWEN3_600M_INST_Q4,
        modelType: 'llm',
        modelFitPolicy: 'refuse',
        modelConfig: {
            device: 'cpu',
            gpuLayers: 0,
            ctxSize: 2048,
        },
    });

    try {
        const run = completion({
            modelId,
            history: [{
                role: 'user',
                content: `You are a technical investigator.
The reports describe separate historical incidents.
They do not prove the cause of the user's current issue.
List plausible explanations supported by the reports.
For each explanation, cite its report ID.
If the cause cannot be determined, explicitly say so.
Never combine separate incidents into one confirmed event.

REPORTS:
${evidence}

QUESTION:
${query}`,
            }],
            stream: true,
            captureThinking: true,
            generationParams: {
                temperature: 0,
                predict: 512,
                reasoningBudget: 0,
            },
        });

        for await (const event of run.events) {
            if (event.type === 'contentDelta') {
                process.stdout.write(event.text);
            }
        }

        const final = await run.final;
        console.log({
            answerLength: final.contentText.length,
            thinkingLength: final.thinkingText?.length ?? 0,
            stats: final.stats,
            stopReason: final.stopReason,
        });

    } finally {
        await unloadModel({ modelId, clearStorage: false });
    }
}

try {
    const query = 'Why does my server keep dying?';
    const results = await retrieve(query, 3);

    console.table(results);

    const evidence = results
        .map(result => `[${result.id}] ${result.text}`)
        .join('\n');

    await generateAnswer(query, evidence);
} finally {
    await close();
}