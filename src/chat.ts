import { createInterface } from 'node:readline/promises';
import { stdin, stdout, cwd } from 'node:process';

import {
    openModel, generate, shutdown
} from "./inference.ts";

import type { Message, GenerateParams } from './inference.ts';

const terminal = createInterface({
    input: stdin,
    output: stdout,
});

let modelId: string | undefined;
let history: Message[] = [];

try {
    console.log('Loading local model...');

    modelId = await openModel();

    console.log('Model ready.');
    console.log('Commands: /clear, /exit\n');

    while (true) {
        const input = (await (terminal.question('You: '))).trim();

        if (input === '/exit') {
            break;
        }

        if (input === '/clear') {
            history = [];
            console.log('Conversation cleared\n');
            continue;
        }

        const requestHistory: Message[] = [
            ...history, {
                role: 'user',
                content: input,
            }
        ];

        stdout.write('\nAssistant: ');

        const result = await generate(
            {
                modelId,
                history: requestHistory,
                onText(text) {
                    stdout.write(text)
                },
            }
        );

        if (result.contentText.trim()) {
            const assistantMessage: Message = {
                role: 'assistant',
                content: result.contentText,
            };

            history = [
                ...requestHistory,
                assistantMessage
            ].slice(-6);
        }

        if (result.stopReason === 'length') {
            console.log('\n[Generation limit reached]');
        }

        console.log('\n');
    }

} catch (error) {
    console.log('Application error:', error);
    process.exitCode = 1;
} finally {
    terminal.close();
    await shutdown(modelId);
}
