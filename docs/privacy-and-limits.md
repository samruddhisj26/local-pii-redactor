# Privacy model and limitations

The detail behind the short README. Checked with `npm run e2e` in Chrome 158 on 2026-12-07.

## Privacy model

What never leaves the tab: the text you paste, the findings, the redacted text, and the placeholder mapping. The mapping lives in memory only; reloading forgets it.

What is downloaded, once: the model files (about 110 MB, of which 109 MB is `onnx/model_quantized.onnx`) from `huggingface.co`, which redirects the large file to a CDN host under `hf.co` (the name varies; `us.aws.cdn.hf.co` was seen). The browser keeps them in Cache Storage (`transformers-cache`). The ONNX Runtime files (a 27 MB `.wasm` and a loader `.mjs`) come from this app's own origin, not from a CDN.

What enforces it, in the production build:

- A **Content-Security-Policy** (a `<meta>` tag added by `build/cspPlugin.ts`): `connect-src` allows only the app itself, `https://huggingface.co` and `https://*.hf.co`, so the browser refuses any other request from page or worker code. The wildcard is there because the CDN host for the model differs by region. `worker-src` includes `blob:` because the worker is started through a one-line in-memory wrapper (`src/worker/createRedactorWorker.ts`): a policy in a `<meta>` tag does not reach a worker started from a file, but a worker started from a `blob:` URL inherits it. The ONNX Runtime itself does not need `blob:`. `script-src` has `'wasm-unsafe-eval'` for WebAssembly and no `'unsafe-eval'` or `'unsafe-inline'`.
- A hand-written **service worker** (`build/service-worker.template.js`, registered only in production) that precaches the app (page, scripts, styles, worker, runtime) under a cache name derived from the build, serves same-origin GET requests cache-first, and never touches cross-origin requests, so the model download is not routed through it. This is what lets the page reload with no network after one online visit.

How this was checked: `e2e/run.mjs` drives the installed Google Chrome (158, headless, macOS) against `vite preview` of the production build, with a fresh browser profile, and records every network request including the worker's. In that run the first load contacted `127.0.0.1:5180` (the app), `huggingface.co` (12 requests) and `us.aws.cdn.hf.co` (2), plus an in-memory `blob:` URL that never touches the network; nothing went to `cdn.jsdelivr.net`; a reload with the model cached made no request to Hugging Face; and with the preview server stopped and the browser set offline the page, worker and model loaded from the caches and redacted text. The run also asked both the page and the worker to fetch `https://example.com/` and the browser refused both (those two refusals are the only policy violations the run allowed; any other one fails it), and the run found nothing from the app in localStorage, sessionStorage, IndexedDB, cookies or the URL. No request URL or body contained any of the pasted test text.

What that does not show: it ran in Chrome on `127.0.0.1` only. Firefox and Safari were not tried, a public host was not tried, and storage eviction by the browser under disk pressure was not tested. In the development server none of the enforcement applies (no service worker, no policy), although the code sends nothing either way.

### What a `<meta>` policy cannot do

`frame-ancestors`, `report-uri`/`report-to` and `sandbox` are ignored when a policy comes from a `<meta>` tag, and a meta tag cannot set the other security headers either. If you host this where you control headers, send the policy as a header as well (adding `frame-ancestors 'none'`), together with:

```text
Content-Security-Policy: <the policy in dist/index.html>; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=()
Strict-Transport-Security: max-age=31536000; includeSubDomains
Cache-Control: no-cache            (for index.html and sw.js, so updates are found)
```

GitHub Pages cannot set response headers, so there only the meta tag applies. The build uses relative URLs (`base: './'`), so it works from a sub-folder; that was not tested on Pages itself. Cross-origin isolation headers (COOP/COEP) would allow multi-threaded WASM; they were not tried.

## Limitations

- **The model misses things.** It is a cased English NER model. In a 41-input check (see `docs/name-detection-investigation.md`) one name written entirely in lowercase was missed, and the model sometimes labels a surname as an organisation; one rule repairs the cases seen. In a Node check it also labelled "Initech" a location. Read the highlighted text before you share the output.
- **Unreadable words.** A word the model's vocabulary cannot read (an emoji, full-width letters) is invisible to the model. The page counts these and says so; the regex detectors still run on them.
- **Kinds of data with no detector:** postal addresses, dates of birth, national ID numbers, usernames, and anything else not in the list above. Internationalised email addresses are not detected. Phone detection needs structure (a `+` or digit groups), so a bare run of digits is not a phone number.
- **The cross-word rule over-merges.** A person directly followed by an organisation the model tagged `I-ORG` becomes one entity, and "Acme Corp Daniel Reyes joined the call." comes out as one organisation.
- **De-anonymize works on literal placeholders.** If the AI tool rewrites `[PERSON_1]` ("the first person"), nothing can restore it. Text you wrote yourself that looks like a placeholder this session issued is restored too. Different spellings of one name share a placeholder and come back as the first spelling seen.
- **Names that cross a chunk boundary** are not handled specially.
- **Single-threaded WASM.** Without cross-origin isolation the model runs on one thread. Inference time was not measured in the browser; the page shows the model and regex time per run under "Findings table".
- **A new version is not used right away.** After a new version is deployed, visitors keep getting the old one until every tab of the app has been closed once: the new service worker waits for the old one's tabs to close, because an old tab loads some files late by hashed name and would not find them in the new build.
- **First load is about 110 MB**, plus the 27 MB runtime file from the app itself (about 6.6 MB gzipped). The runtime files used are the `asyncify` build; the library picks a different one for Safari older than 26, and that was not tried.
- It reduces the chance of leaking personal data. It does not guarantee anything.
