# qvac-lab

I started this repository to get a better understanding of local AI inference using Tether's QVAC SDK. What began as a few experiments with small language models has gradually turned into a working local RAG pipeline.

I'm working towards an offline technical investigator that can search engineering documentation, logs and incident reports without sending any of that information to a remote inference service.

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

## Next steps

I'm currently working on document ingestion, chunking and preserving source references through the retrieval pipeline. The project is still experimental, and there is more work to be done on evaluating the reliability of generated answers.