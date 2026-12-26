# qvac-lab

I started this repository to get a better understanding of local AI inference using Tether's QVAC SDK. What began as a few experiments with small language models has gradually turned into a working local RAG pipeline.

## Offline investigator CLI

Investigate a synthetic checkout outage. Two charges settled for order 17.
Can you find the differing keys in the gateway log, then locate the retry bug?

```bash
# Node 24.13+ or Node 26, from the project root
npm ci
npm test
npm run typecheck
npm run investigate -- index examples/checkout
npm run investigate -- search "Where is the idempotency key generated?"
npm run investigate -- ask "Why might order 17 have been charged twice?"
QVAC_JSON=1 node src/investigate.ts ask "What happened after the 504?"
```

The first index needs EmbeddingGemma and the first answer needs Qwen.
Allow network access to download both, then retry with the network disconnected
to check your local cache. The CLI uses CPU inference and loads one model at a time.
The original experiments below remain independent.

### How to review the answer

Compare each bracketed number with the matching excerpt and its inclusive,
one-based source lines. Paths are relative to the last indexed directory.
Look for keys A and B in gateway.txt and a fresh UUID per call in client.ts.
Try an unrelated question such as "Who approved the release?" to check for
unsupported claims. Citations are checked for presence and range only.
A valid number cannot guarantee a true claim. Search always returns up to
three nearest passages, even for a weak match. Scores are cosine similarities.

### Scope and trade-offs

- Point index at a small, trusted, curated directory. It reads UTF-8 md, txt,
  log, ts, tsx, js, jsx, py, cpp and dart files. It skips hidden entries,
  symlinks, common build folders and files containing NUL bytes. This is
  not secret detection. Use synthetic or public data.
- Paragraphs split at blank lines and at 384 UTF-8 bytes to budget space
  for three excerpts within a 2048-token context. Long lines can span
  multiple passages. Byte limits are conservative estimates, not token counts.
- Limits are 512 KiB per file, 4 MiB total and 5,000 passages. Reindex
  after edits. Each successful index replaces the previous snapshot in
  .qvac/investigator.sqlite. Text and vectors are stored unencrypted.
  The database is ignored by Git. Queries do not reread the original files.
- Embeddings are normalized once. A linear scan of SQLite JSON vectors keeps
  ranking inspectable at this scale. The TurboVec experiments below explore
  alternatives for larger collections. Ctrl+C requests cancellation between
  model operations. An active download or generation may finish first.
- npm test runs without model downloads. Its CLI integration test simulates
  the SDK. Use the commands above to check real model behavior.


## What I've implemented so far

- Local inference with Qwen3 and EmbeddingGemma
- Semantic search using cosine similarity, initially implemented from scratch in TypeScript
- Retrieval evaluation with Hit@1 and Hit@3
- Persistent embeddings and native TurboVec indexes
- F32 and Q4 vector storage experiments
- Retrieval-augmented generation with references to source documents

## One interesting finding

While experimenting with TurboVec, I noticed that a Q4 index containing six vectors was considerably larger than its F32 equivalent. I repeated the experiment with larger indexes to see how their sizes changed.

| Number of vectors | F32 | Q4 |
| ---: | ---: | ---: |
| 6 | 18.09 KiB | 836.21 KiB |
| 100 | 300.83 KiB | 873.33 KiB |
| 1,000 | 3,007.86 KiB | 1,219.83 KiB |

At 1,000 vectors, the Q4 snapshot was approximately 59% smaller than F32. The fixed overhead makes quantization an interesting trade-off for smaller indexes.

These measurements were taken using 768-dimensional vectors on an AMD Ryzen 7 5825U. I reused a small set of embeddings with unique IDs to isolate storage growth, rather than trying to benchmark search accuracy or speed.

## Running the experiments

I am currently using Node.js 26.13.1 under WSL, with `@qvac/sdk@0.27.0` pinned in the project.

```bash
npm ci
node src/build-index.ts
node src/rag-lab.ts

node src/build-vector-index.ts
node src/build-quantized-index.ts
node src/vector-search.ts incidents.qvi
node src/vector-search.ts incidents-q4.qvi
node src/benchmark-storage.ts
```

The incident reports are synthetic examples. Models may need to be downloaded on the first run, but inference runs locally. Generated indexes are intentionally not committed.

## Reproduce the evaluation

I ran ten synthetic questions on an AMD Ryzen 7 5825U (CPU only) under WSL
with Node.js 26.13.1 and `@qvac/sdk@0.27.0`. EmbeddingGemma 300M Q4_0
retrieves passages and Qwen3 600M Q4 generates answers.

```bash
npm ci
npm run evaluate
npm run evaluate -- --answers
```

The evaluator copies the checkout example into a temporary directory and
adds a database outage. Eight questions have expected evidence. Two ask for
missing details (the release approver and the payment amount). The first run
writes `.qvac/evaluation-search.json` and the second writes `.qvac/evaluation-ask.json`.

| Metric | Result |
| --- | ---: |
| Hit@1 | 87.5% |
| Hit@3 | 100% |
| MRR@3 | 0.9375 |
| All Evidence@3 | 100% |
| Citation rate | 100% |
| Relevant citation rate | 87.5% |
| Explicit abstention | 0% (0/2) |

Retrieval and citation rates cover the eight answerable questions. All
expected passages appeared in the top three. Seven answers cited only
expected passages. Neither missing-detail question got an explicit
`Unknown`. This small synthetic baseline does not measure production accuracy.

Mean retrieval time across all ten questions was 22.11 seconds in the
retrieval-only run and 40.46 seconds in the full run. Both timings include
loading and unloading the embedding model per query and exclude generation.

### Observed failure cases

Manual inspection identified three notable generation failures:

- The model confused the recommended idempotency mitigation with
  the actual source implementation.
- The model cited an unrelated database incident when asked who
  approved a release.
- The model returned transaction metadata instead of acknowledging
  that a payment amount was unavailable.

These cases demonstrate that retrieving relevant passages and
producing valid citation identifiers do not guarantee factual accuracy.

Planned improvements include evidence sufficiency assessment,
structured generation, quotation verification and model comparisons.

## License

Copyright 2026 Jimkelly Nzioka.

The original code in this repository is licensed under the
[Apache License 2.0](LICENSE). QVAC, model weights and third-party
dependencies remain subject to their respective licenses.
