# Checkout outage • synthetic incident INC-42
A payment provider accepted requests but delayed responses for 12 seconds. Checkout returned 504 after five seconds. Repeating a charge without reusing its idempotency key created duplicate payments.

Mitigation: keep the same key on retries and reconcile pending payments by provider reference before issuing another charge.
