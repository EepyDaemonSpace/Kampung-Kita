import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Makes the built game installable and playable offline: links the manifest and writes `sw.js`,
 * which keeps every built file. A new build installs beside the old one and takes over once the
 * game has been closed, so a running game never loses files under its feet.
 */
export function pwa(publicDir: string): Plugin {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? walk(path) : [path];
    });

  return {
    name: 'kampung-kita-pwa',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml: () => [
      { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'icon', type: 'image/png', href: './icons/icon-192.png' }, injectTo: 'head' },
      { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icons/apple-180.png' }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'theme-color', content: '#2f6b6e' }, injectTo: 'head' },
      { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
    ],
    generateBundle(_options, bundle) {
      const hash = createHash('sha256');
      const copied = walk(publicDir).map((path) => {
        hash.update(readFileSync(path));
        return relative(publicDir, path).replaceAll('\\', '/');
      });
      const page = bundle['index.html'];
      if (page?.type === 'asset') hash.update(page.source);
      const files = ['./', ...Object.keys(bundle), ...copied].sort();
      hash.update(files.join());

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'kampung-kita-${hash.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kampung-kita-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// ignoreVary: module scripts send an Origin header the cached copy was not fetched with
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const cached = () => caches.match(request, { ignoreSearch: true, ignoreVary: true });
  // the page comes from the network when there is one, so a new build shows at once; its files are named by content.
  // shortcut: a very slow network is waited for; add a timeout if that is ever felt
  if (request.mode === 'navigate') event.respondWith(fetch(request).then((res) => (res.ok ? res : cached().then((hit) => hit ?? res)), () => cached()));
  else event.respondWith(cached().then((hit) => hit ?? fetch(request)));
});
`,
      });
    },
  };
}
