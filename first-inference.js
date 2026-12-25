import {
    loadModel,
    completion,
    unloadModel,
    close,
    QWEN3_600M_INST_Q4
} from "@qvac/sdk";

let modelId;

try {
    console.log("Loading model...");

    const loadStart = performance.now();

    modelId = await loadModel({
        modelSrc: QWEN3_600M_INST_Q4,
        modelConfig: {
            ctxSize: 2048,
        },
        modelFitPolicy: 'refuse',

        onProgress: (progress) => {
            process.stdout.write(
                `\rDownloading: ${progress.percentage.toFixed(1)}%`
            );
        }
    });

    const loadDuration = performance.now() - loadStart;

    console.log('\nModel loaded.');
    console.log(`Load time: ${(loadDuration / 1000).toFixed(2)} seconds`);

    const history = [
        {
            role: 'user',
            content: "Explain what a mutex is in one short sentence"
        }
    ];

    console.log('\nResponse:\n');

    const inferenceStart = performance.now();

    const result = completion({
        modelId,
        history,
        stream: true,
        captureThinking: true,

        generationParams: {
            temperature: 0.3,
            predict: 256
        }
    });

    for await (const event of result.events) {
        if (event.type === 'contentDelta') {
            process.stdout.write(event.text);
        }
    }

    const final = await result.final;

    const inferenceDuration = performance.now() - inferenceStart;

    console.log('\n\nPerformance statistics:');

    console.dir(final.stats);

    console.log(`Inference time : ${(inferenceDuration / 1000).toFixed(2)} seconds`);

    console.log(`Stop reason: ${final.stopReason}`);

}  finally {
    try {
        if (modelId) {
            await unloadModel({modelId, clearStorage: false});
        }
    } finally {
        await close();
    }
}