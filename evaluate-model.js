import {
    loadModel,
    completion,
    unloadModel,
    close,
    QWEN3_600M_INST_Q4
} from '@qvac/sdk';

const prompts = [
    'Reply with exactly the word HELLO.',
    'What is 2 + 2? Give only the number.',
    'Explain what a mutex is in one short sentence.'
];

let modelId;

try {
    const loadStart = performance.now();

    modelId = await loadModel({
        modelSrc: QWEN3_600M_INST_Q4,

        modelConfig: {
            ctxSize: 2048
        },

        modelFitPolicy: 'refuse'
    });

    const loadDuration = performance.now() - loadStart;

    console.log(
        `Load time: ${(loadDuration / 1000).toFixed(2)} seconds`
    );

    for (const prompt of prompts) {
        const history = [
            {
                role: 'user',
                content: prompt
            }
        ];

        console.log('\nPrompt:');
        console.log(JSON.stringify(history));

        const result = completion({
            modelId,
            history,
            stream: true,
            captureThinking: true,

            generationParams: {
                temperature: 0,
                seed: 42,
                predict: 256
            }
        });

        for await (const event of result.events) {
            if (event.type === 'contentDelta') {
                process.stdout.write(event.text);
            }
        }

        const final = await result.final;

        console.log('\n\nFinal response:');
        console.log(final.contentText);

        console.log('\nStatistics:');
        console.dir(final.stats);

        console.log(`Stop reason: ${final.stopReason}`);
        console.log('--------------------------------');
    }
} finally {
    try {
        if (modelId) {
            await unloadModel({
                modelId,
                clearStorage: false
            });
        }
    } finally {
        await close();
    }
}