import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Lists every built file in the service worker, so the booth keeps working with the network unplugged. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    closeBundle() {
      const root = 'dist';
      const files = readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
        .filter((file) => file !== 'sw.js' && !file.endsWith('.map'));
      const hash = createHash('sha256');
      for (const file of files) hash.update(file).update(readFileSync(join(root, file)));
      const version = hash.digest('hex').slice(0, 12);
      const worker = readFileSync('src/offline/sw.js', 'utf8')
        .replace('__VERSION__', version)
        .replace("['__FILES__']", JSON.stringify(['./', ...files]));
      writeFileSync(join(root, 'sw.js'), worker);
    },
  };
}

export default defineConfig({
  base: './',
  // three separate pages: an address that does not exist is an error, not the game
  appType: 'mpa',
  plugins: [offline()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { game: 'index.html', board: 'board.html', moment: 'moment.html' } },
  },
});
