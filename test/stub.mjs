import { registerHooks } from 'node:module';
const sdk = `
export const EMBEDDINGGEMMA_300M_Q4_0 = 'e', QWEN3_600M_INST_Q4 = 'q';
let active;
export function loadModel({modelSrc}) {
    if (active) throw Error('Concurrent models');
    return active = modelSrc;
}
export function unloadModel() { active = undefined; }
export function close() { if (active) throw Error('Model leak'); }
export function embed({input}) {
    if (active !== 'e') throw Error('Expected encoder');
    return { embedding: input.includes('504') ? [1,0] : [0,1] };
}
export function completion() {
    if (active !== 'q') throw Error('Expected generator');
    return { events: [], final: { contentText: 'Timeout [1]' } };
}`;
registerHooks({
    resolve(name, ctx, next) {
        if (name === '@qvac/sdk') return { url: 'data:text/javascript,' + encodeURIComponent(sdk), shortCircuit: true };
        return next(name, ctx);
    }
});
