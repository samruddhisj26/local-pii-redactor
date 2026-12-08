import { createHash } from 'node:crypto'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Plugin } from 'vite'

const TEMPLATE = new URL('./service-worker.template.js', import.meta.url)
const SERVICE_WORKER_FILE = 'sw.js'

// After the build has written dist/, lists every file in it and writes
// dist/sw.js: the template with that list and a cache name made from a hash of
// the files' contents. Not a general PWA plugin: it does what one small app needs.
export function precachePlugin(): Plugin {
  return {
    name: 'precache-service-worker',
    apply: 'build',
    async writeBundle(options) {
      const outDir = options.dir!
      const paths = (await readdir(outDir, { recursive: true }))
        .map((path) => path.split('\\').join('/'))
        .filter((path) => path !== SERVICE_WORKER_FILE)
      const files: string[] = []
      for (const path of paths.sort()) {
        if ((await stat(join(outDir, path))).isFile()) files.push(path)
      }

      // The worker's own source is part of the hash, so a change to it alone
      // also gets a new cache name.
      const template = await readFile(TEMPLATE, 'utf8')
      const hash = createHash('sha256').update(template)
      for (const path of files) hash.update(path).update(await readFile(join(outDir, path)))
      const buildId = hash.digest('hex').slice(0, 12)

      // './' is the page itself (the address people type), index.html its file.
      const precachePaths = ['./', ...files]
      const source = template
        .replace('__BUILD_ID__', buildId)
        .replace('/* __PRECACHE_PATHS__ */ []', JSON.stringify(precachePaths, null, 2))
      await writeFile(join(outDir, SERVICE_WORKER_FILE), source)
    },
  }
}
