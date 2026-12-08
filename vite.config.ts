import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cspPlugin } from './build/cspPlugin.ts'
import { precachePlugin } from './build/precachePlugin.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), cspPlugin(), precachePlugin()],
  // Relative URLs, so the build works at the root of a domain and in a
  // sub-folder (a GitHub Pages project site) alike.
  base: './',
  // Checked with `vite build`: the default 'iife' ALSO builds with the
  // transformers.js worker (its dynamic import of the ONNX runtime is a
  // variable URL, so Rollup does not split chunks). 'es' is set so the
  // production worker is a real module like the dev one and keeps
  // import.meta.url, which onnxruntime-web uses 14 times, as is.
  // The ONNX runtime's .wasm and loader are imported with `?url` in the worker
  // and served by the app itself; see redactor.worker.ts.
  worker: { format: 'es' },
  test: {
    // The tracker is pure logic, so tests need no DOM.
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
