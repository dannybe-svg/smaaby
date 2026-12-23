import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// Skriver en service worker, der forudindlæser hele spillet, så det virker offline.
function offline() {
  let out;
  return {
    name: 'offline', apply: 'build', configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
      const files = walk(out).filter((f) => !f.endsWith('sw.js')).sort(), h = createHash('sha256').update(readFileSync(resolve('scripts/sw.template.js'))); files.forEach((f) => h.update(f.slice(out.length)).update(readFileSync(f)));
      const list = ['./', ...files.map((f) => './' + relative(out, f).replaceAll('\\', '/'))];
      writeFileSync(join(out, 'sw.js'), readFileSync(resolve('scripts/sw.template.js'), 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
    },
  };
}
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 }, plugins: [offline()] });
