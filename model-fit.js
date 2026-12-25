import {
    assessModelFit,
    QWEN3_600M_INST_Q4,
    close
} from "@qvac/sdk";

try {
    const result = await assessModelFit({
        models: [
            {
                modelSrc: QWEN3_600M_INST_Q4,
                modelConfig: {
                    ctxSize: 2048,

                }
            }
        ]
    });
    console.dir(result, {depth: null});
} catch {

} finally {
    await close();
}