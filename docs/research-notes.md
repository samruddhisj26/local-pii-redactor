# Research notes: local-pii-redactor (researched 2026-12-07)

These are dated notes from before the build; the CDN default they describe was replaced by self-hosting in phase 5.

Tiers: 1 = official docs/source/maintainers, 2 = credible engineering posts, 3 = weak. Status: verified = one tier-1 or two tier-2; unverified otherwise.
"Source read" below = I downloaded the published npm tarball of @huggingface/transformers 4.3.2 and read src/ directly.

## 1. Scaffold

- Versions on npm "latest" 2026-12-07 (tier 1, npm registry): vite 8.4.1 (published 2026-12-02; engines node ^20.19 || >=22.12, Node 26.5 OK), react 19.3.1 (2026-10-14), tailwindcss 4.3.5 and @tailwindcss/vite 4.3.5 (2026-11-06), @vitejs/plugin-react 6.3.1. verified.
- Tailwind with Vite, current docs (tier 1, tailwindcss.com/docs/installation/using-vite): `npm install tailwindcss @tailwindcss/vite`; in vite.config add `import tailwindcss from '@tailwindcss/vite'` and `plugins: [tailwindcss()]`; in the CSS file `@import "tailwindcss";`. No tailwind.config.js or postcss config needed (v4). verified.
- Worker (tier 1, vite.dev/guide/features#web-workers): `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })` is "the recommended way"; `?worker` suffix imports are the older alternative. "During development this relies on browser native support, but for the production build it is compiled away"; in production the worker is emitted as a separate chunk. verified.
- Dev vs prod gotchas: the worker-options page (worker.format default 'iife') was not retrieved (fetch timed out). Unverified: when a worker uses code splitting or dynamic import, set `worker: { format: 'es' }` in vite.config. Check this in phase 1 by running `vite build` and `vite preview`, not just dev.
- Note: the Vite docs say "compiled away" in production; the worker only gets bundled at build time, so a worker that works in dev can still fail in `vite build`. Test both.

## 2. Transformers.js token classification

- Version: @huggingface/transformers 4.3.2 latest (published 2026-10-27); dist-tag next = 4.4.0-next.1. It is a 4.x release, so older v3 tutorials may not match. verified (npm).
- Source read, src/pipelines/token-classification.js (tier 1):
  - `async _call(texts, { ignore_labels = ['O'], aggregation_strategy = 'none' } = {})`
  - `if (aggregation_strategy !== 'none' && aggregation_strategy !== 'simple') throw new Error('Invalid aggregation_strategy ... Must be one of "none" or "simple".')`
  - So only `none` and `simple` exist. No `first`/`average`/`max`.
  - Raw output item: `{ entity, score, index, word }` with the source comment `// TODO: Add support for start and end` (line 162). Grouped item: `{ entity_group, score, word }`.
  - The JSDoc types declare optional `start?`/`end?` ("Both variants also carry optional start / end character offsets") but the code never sets them. So start/end are absent at runtime. The type docs mislead. verified.
  - `this.tokenizer(texts, { padding: true, truncation: true })` is called with no max_length. Input beyond the tokenizer's model_max_length (512 for this model) is silently truncated (the truncation default length is unverified in tokenizer source, but the model's tokenizer_config says model_max_length 512).
  - The grouping function works on the filtered token list (O tokens removed) and only compares tags. Two entities separated by 'O' tokens with the same tag and an I- prefix would merge (the code checks tag equality and non-B prefix, not index adjacency). Edge case, but relevant for PII.
  - Grouped `word` comes from `tokenizer.decode(ids)`, so it is the decoded (lowercase-preserved for cased model, whitespace-normalised) text, not a slice of the original. It can differ from the input (clean_up_tokenization_spaces: true).
- Offset mappings: grep of 4.3.2 src for `offset_mapping` / `return_offsets` finds nothing (only Whisper time offsets). Tokenizer offset mappings are not available. verified (absence in source of this version; I did not search issues for a maintainer statement, so no maintainer recommendation retrieved).
- Simplest correct workaround (my recommendation, not a maintainer quote): call with default `aggregation_strategy: 'none'`, take raw tokens `{entity, index, word}`, merge B-/I- yourself with the extra rule that tokens must have consecutive `index`, then locate each word sequence in the original string with a forward-moving cursor (`text.indexOf(piece, cursor)`; strip `##` from wordpieces; BERT uncased handling not needed because the model is cased; check case-insensitively as a fallback). Cursor-based search gives character offsets and avoids matching earlier duplicates. Alternative: run the 'simple' output and locate `word` by the same cursor approach, but decode can alter spacing, so the raw-token route is safer.

## 3. Models

- Xenova/distilbert-base-NER: does NOT exist. The hub API and resolve URLs return 401 "Invalid username or password" (the hub's response for a missing repo). Not retrieved as present, so treat as nonexistent. verified (single probe; re-check by opening huggingface.co/Xenova/distilbert-base-NER in a browser).
- Xenova/bert-base-NER exists (tier 1, hub API): last modified 2026-09-14, sha 8e892123..., library transformers.js, ~53.5k downloads, base_model dslim/bert-base-NER, licence MIT (card says license: mit; base model dslim/bert-base-NER also mit, trained on conll2003, English).
  - File sizes in bytes (hub tree listing):
    - onnx/model.onnx (fp32) 431,172,606
    - onnx/model_fp16.onnx 215,805,679
    - onnx/model_quantized.onnx (dtype q8) 108,952,255 (header x-linked-size confirmed)
    - onnx/model_int8.onnx 108,486,236; model_uint8.onnx 108,486,273
    - onnx/model_q4.onnx 144,540,477; model_q4f16.onnx 93,661,735; model_bnb4.onnx 139,232,164
    - tokenizer.json 668,923; vocab.txt 213,450; config.json 999; tokenizer_config.json 385; special_tokens_map.json 125
  - Dtype to file mapping from source (src/utils/dtypes.js): fp32 '', fp16 '_fp16', int8 '_int8', uint8 '_uint8', q8 '_quantized', q4 '_q4'. Default dtype on wasm is q8, on any other device fp32 (so WebGPU would pull the 431 MB file unless dtype is set).
  - Total first download on WASM/q8: about 110 MB (108.95 MB model + ~0.9 MB tokenizer/config).
  - Labels (config.json id2label): O, B-MISC, I-MISC, B-PER, I-PER, B-ORG, I-ORG, B-LOC, I-LOC. There is MISC, which the plan did not mention; decide whether to ignore it.
  - Cased: yes (`do_lower_case: false`, tokenizer_class BertTokenizer). Max sequence length 512 (config max_position_embeddings 512; tokenizer model_max_length 512), in wordpiece tokens including [CLS]/[SEP].
- Long text: the pipeline truncates silently at 512 tokens, so everything after is unredacted, a privacy bug. The library has no chunking for token classification in the source read. Handle it yourself: chunk by tokens or characters (e.g. about 1,500 chars or split on paragraph/sentence boundaries), run each chunk, add the chunk's char offset to each span, and use overlap or boundary-aligned splits. Unverified as a recommended pattern; it is my engineering suggestion. Also add a visible warning if any chunk is near the limit.

## 4. Device

- Default device in browser (source, src/backends/onnx.js): `supportedDevices` gets 'webgpu' only if `apis.IS_WEBGPU_AVAILABLE`; `defaultDevices = ['wasm']`. With no `device` option, Transformers.js uses WASM, not WebGPU. verified.
- `device: 'webgpu'` returns exactly `['webgpu']` as execution providers. If WebGPU is unsupported, `deviceToExecutionProviders` throws `Unsupported device: "webgpu"...`. No automatic fallback to WASM for an explicit device. `device: 'auto'` returns the whole supported list (webgpu then wasm) as an ORT provider priority list, which lets ORT try in order, but I did not verify what happens when webgpu session creation fails at runtime. verified for the throw and the default; auto behaviour unverified. Plan: feature-detect (`'gpu' in navigator` and `await navigator.gpu.requestAdapter()`), try webgpu in try/catch, and on error recreate the pipeline with `device: 'wasm'`.
- So the user's expectation of "WebGPU falls back to WASM automatically" is only partly true; see section 6.
- WebGPU inside a dedicated Web Worker in Chrome: not confirmed from a primary source here. The official guide (tier 1, huggingface.co/docs/transformers.js/guides/webgpu) says only "set device: 'webgpu'", ~85% global support as of March 2026, flags for Firefox/older Chromium, and warns of issues "even if it can run in WASM". Unverified for workers specifically; the library's own demos use workers, but I did not check. Test it in phase 1/2.
- Quantized models on WebGPU: no documented BERT-specific problem found. One discussion (tier 3) reports a quantized wav2vec2-bert failing on a WebGPU kernel (unsupported op). The guide warns of WebGPU issues. For this model, WebGPU would default to fp32 (431 MB) or fp16 (216 MB). Recommend WASM + q8 as the baseline, treat WebGPU as optional. Unverified.
- WASM speed for a ~110M-param BERT: no published numbers found (one tier-3 post claims WebGPU is 10-15x faster than WASM depending on model, unverified). Must measure yourself. Note default `wasm.proxy = false` and WASM threads need cross-origin isolation (COOP/COEP headers) to use multiple threads; without them it runs single-threaded (ORT behaviour, from memory: unverified here).

## 5. Caching and offline

- Cache: Cache API, cache name `transformers-cache` (src/env.js: `env.cacheKey` default 'transformers-cache'; `env.useBrowserCache` true when available; `env.useWasmCache` also true, caching the WASM binary and factory .mjs "enables offline usage"). Entries are keyed by the request URL (hub resolve URL). Set `env.allowLocalModels`/`env.allowRemoteModels` to control sources; browser default allowLocalModels=false. verified (source).
- progress_callback events (src/utils/hub.js, core.js, pipelines.js). Per file, objects with `status` and: 
  - `initiate`: `{status, name, file}`
  - `download`: `{status, name, file}`
  - `progress`: `{status, name, file, progress (0-100), loaded, total}`
  - `done`: `{status, name, file}`
  - `progress_total` (aggregate): `{status, name, progress, loaded, total, files}` where `files` is a map of per-file {loaded,total}
  - `ready`: `{status, task, model}`
  verified. If the file comes from cache you still get a final progress with progress 100 (hub.js lines ~392-402 comment "fire the final progress callback"), so a cached load is fast but still emits events. Aggregate progress_total is the simplest thing to drive a progress bar from.
- ONNX Runtime WASM: default loads from a CDN. src/backends/onnx.js sets `ONNX_ENV.wasm.wasmPaths = { mjs, wasm }` to `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ONNX_ENV.versions.web}/dist/ort-wasm-simd-threaded.asyncify.{mjs,wasm}` unless wasmPaths is already set (Safari below 26 without WebGPU uses the non-asyncify files). Transformers.js 4.3.2 depends on onnxruntime-web `1.31.0-dev.20260914-8d85527a0`. verified.
  - So by default the app makes a third-party request to cdn.jsdelivr.net on first load. After that, `useWasmCache` stores it in the Cache API for offline use, but the first load is third-party and the cached copy is only as good as that first fetch. Model files come from huggingface.co (and its CDN) on first load: also third party, unavoidable unless you self-host the model.
  - Sizes (onnxruntime-web 1.31.1 tarball; the pinned dev version may differ slightly): ort-wasm-simd-threaded.asyncify.wasm 28,747,738 bytes, .asyncify.mjs 53,457; non-asyncify .wasm 14,848,852. The asyncify .wasm is about 28.7 MB, which is a large part of the offline payload.
  - Self-host: copy the `ort-wasm-simd-threaded.asyncify.{mjs,wasm}` from `node_modules/onnxruntime-web/dist/` to `public/` (or import with `?url`) and set `env.backends.onnx.wasm.wasmPaths = { mjs: '/ort/ort-wasm-simd-threaded.asyncify.mjs', wasm: '/ort/ort-wasm-simd-threaded.asyncify.wasm' }` before creating the pipeline (an object with both keys also triggers the library's WASM cache path). Setting a string prefix also works for ORT itself but the object form is what the library's cache code checks. The exact API path `env.backends.onnx.wasm` is from the docs/convention; the source read confirms `ONNX_ENV.wasm.wasmPaths` is the target. Check the installed onnxruntime-web version after `npm install` and copy files from that exact version.
  - Self-host the model too for zero third-party requests: put files under `public/models/Xenova/bert-base-NER/{config.json,tokenizer.json,tokenizer_config.json,special_tokens_map.json,onnx/model_quantized.onnx}`, set `env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = '/models/'`. Otherwise, after first load, nothing more is fetched; Cache API serves the files.
- The dist also ships a `ort-wasm-simd-threaded.jsep.mjs` in the transformers package (used for WebGPU builds); I did not trace which file loads when.

## 6. Plan vs library, stated plainly

1. `aggregation_strategy: 'simple'` exists, but only `none`/`simple`, and results have no `start`/`end` (a TODO in source). The plan's character-offset span merging cannot take offsets from the library. You must compute offsets yourself (section 2).
2. `Xenova/distilbert-base-NER` does not exist; only `Xenova/bert-base-NER` (MIT, ~109 MB q8). Labels include MISC.
3. WebGPU does not fall back to WASM automatically when you pass `device: 'webgpu'`; it throws if unsupported. Default device is already WASM. The app must detect and choose, or use `device: 'auto'` (runtime failure behaviour unverified).
4. Long text is silently truncated at 512 tokens; the plan needs chunking or PII will pass through unredacted.
5. Offline is not automatic: the ONNX Runtime WASM binaries default to a jsDelivr CDN URL. Self-hosting `wasmPaths` (and optionally the model) is required for "no third-party requests".
6. Cache API caching works out of the box (`transformers-cache`); that part of the plan is correct.
7. Pipeline version: 4.3.2 (not v2/v3 era); check tutorials against this.

## Gaps

- Vite `worker.format` doc page not retrieved; Vite dev/prod worker differences beyond "compiled away" unchecked.
- No maintainer issue/comment retrieved about start/end offsets; conclusion is from source only.
- WebGPU in a Web Worker not confirmed from a primary source; `device: 'auto'` runtime-fallback behaviour not confirmed.
- No published WASM latency numbers for BERT-base found; measure locally. COOP/COEP and threading not verified.
- Tokenizer truncation default length not read in tokenizer source.
- Exact file names/sizes of the pinned dev onnxruntime-web build not downloaded (used 1.31.1).

## Sources

1. [T1] npm registry (registry.npmjs.org) for vite, react, tailwindcss, @tailwindcss/vite, @vitejs/plugin-react, @huggingface/transformers, onnxruntime-web, retrieved 2026-12-07.
2. [T1] @huggingface/transformers 4.3.2 npm tarball source: src/pipelines/token-classification.js, src/backends/onnx.js, src/env.js, src/utils/hub.js, src/utils/core.js, src/pipelines.js, src/utils/dtypes.js, package.json.
3. [T1] Hugging Face hub API and file listing: huggingface.co/api/models/Xenova/bert-base-NER (+ tree), config.json, tokenizer_config.json, README; dslim/bert-base-NER card (MIT); Xenova/distilbert-base-NER probe (401).
4. [T1] vite.dev/guide/features#web-workers
5. [T1] tailwindcss.com/docs/installation/using-vite
6. [T1] huggingface.co/docs/transformers.js/guides/webgpu and /guides/dtypes
7. [T1] onnxruntime-web 1.31.1 npm tarball (dist file sizes)
8. [T3] sitepoint.com/webgpu-vs-webasm-transformers-js (WebGPU vs WASM speed claim, not verified); a GitHub discussion on quantized wav2vec2-bert WebGPU kernel failure, seen only via search summary.
