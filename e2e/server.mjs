import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const viteBin = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))

/** Serves the production build (dist/) with `vite preview` and returns a handle to stop it. */
export async function startPreview(port) {
  const child = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  const exited = new Promise((resolve) => child.once('exit', resolve))

  const url = `http://127.0.0.1:${port}/`
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null) throw new Error(`vite preview exited early:\n${output}`)
    try {
      if ((await fetch(url)).ok) break
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    if (attempt === 49) throw new Error(`vite preview did not answer on ${url}:\n${output}`)
  }

  return {
    url,
    isRunning: () => child.exitCode === null,
    stop: async () => {
      if (child.exitCode === null) child.kill('SIGTERM')
      await exited
    },
  }
}
