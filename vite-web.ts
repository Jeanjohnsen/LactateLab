// What turns the build into a web page that works offline and cannot send anything anywhere.

import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** Only the page's own files. No other host can be reached, not by a mistake in our code nor by a dependency. */
const POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self'", "manifest-src 'self'", "worker-src 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ')

const worker = (version: string, files: string[]) => `// Written by vite-web.ts at build time.
const CACHE = 'lactatelab-${version}'
const FILES = ${JSON.stringify(files)}
// Many servers send "Vary: Origin" with files that never vary. Without this the stored copy would be passed over.
const ANY = { ignoreVary: true }
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lactatelab-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  // The page itself comes from the network when there is one, so an update shows at the next visit.
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match('./', ANY)))
    return
  }
  e.respondWith(caches.match(request, ANY).then((hit) => hit ?? fetch(request)))
})
`

/** Leaves the desktop app alone: Tauri serves the files itself and sets its own policy. */
export function webPage(): Plugin {
  const desktop = process.env.TAURI_ENV_PLATFORM !== undefined
  return {
    name: 'lactatelab-web',
    apply: 'build',
    transformIndexHtml: () =>
      desktop ? [] : [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        if (desktop) return
        const fixed = readdirSync('public')
        const files = [...Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.map')), ...fixed]
        const hash = createHash('sha256')
        for (const f of Object.values(bundle)) hash.update(f.type === 'chunk' ? f.code : f.source)
        for (const f of fixed) hash.update(readFileSync(`public/${f}`))
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker(hash.digest('hex').slice(0, 12), ['./', ...files.map((f) => `./${f}`)]) })
      },
    },
  }
}
