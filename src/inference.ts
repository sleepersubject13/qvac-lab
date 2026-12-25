import {
    loadModel,
    completion,
    unloadModel,
    close,
    QWEN3_600M_INST_Q4
} from "@qvac/sdk";

export type Message = {
    role: 'user' | 'assistant';
    content: string;
};

export interface GenerateParams {
    modelId: string,
    history: Message[],
    onText: (text: string) => void,
};

export async function openModel(): Promise<string> {
    return await loadModel({
        modelSrc: QWEN3_600M_INST_Q4,
        modelConfig: {
            ctxSize: 2048
        },
        modelFitPolicy: 'refuse',
    });
}

export async function generate({ modelId, history, onText }: GenerateParams) {
    const result = completion({
        modelId,
        history,
        stream: true,
   
captureThinking: false,
        generationParams: {
            temperature: 0.3,
            predict: 512
        }
    });

    for await (const event of result.events) {
        if (event.type === 'contentDelta') {
            onText(event.text)
        }
    }

    return await result.final;
}

export async function shutdown(modelId?: string): Promise<void> {
    try {
        if (modelId) {
            await unloadModel({ modelId, clearStorage: false });
        }
    } finally {
        await close();
    }
}