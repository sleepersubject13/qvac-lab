// Synthetic reproduction. Each call incorrectly creates a new key.
export function charge(order: string) {
    return { order, idempotencyKey: crypto.randomUUID() };
}
