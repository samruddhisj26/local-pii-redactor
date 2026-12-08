import type { Plugin } from 'vite'

// What the page and the worker may load and contact. The point of this app is
// that the text goes nowhere, and this is the part the browser enforces
// instead of us promising it.
//
// connect-src is the one that matters for privacy: fetch, XHR, WebSocket and
// the like can only reach this site and the Hugging Face hosts the model comes
// from. huggingface.co answers with a redirect to a CDN under hf.co for the big
// file; the CDN host name varies (we saw us.aws.cdn.hf.co), hence the wildcard.
const POLICY = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' lets WebAssembly compile and nothing else: it is not 'unsafe-eval'.
  "script-src 'self' 'wasm-unsafe-eval'",
  // blob: is needed by createRedactorWorker.ts, so that the worker inherits this
  // policy. The ONNX runtime itself does not need it (see redactor.worker.ts).
  "worker-src 'self' blob:",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://huggingface.co https://*.hf.co",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

// Production only: the dev server needs inline scripts for hot reload.
export function cspPlugin(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' },
    ],
  }
}
