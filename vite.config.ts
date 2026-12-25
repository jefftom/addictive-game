import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const web = (file: string): URL => new URL(`./web/${file}`, import.meta.url);

export default defineConfig({
  // Relative base so the build works on GitHub Pages sub-paths and as a single file.
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
    // Fonts stay separate, cacheable files (they would bloat the render-blocking CSS);
    // scripts/build-single.mjs inlines them for the single-file build.
    assetsInlineLimit: (file, content) => !file.endsWith('.woff2') && content.length < 100_000,
    cssCodeSplit: false,
    sourcemap: false,
  },
  plugins: [
    {
      // The bundled fonts' SIL OFL licence ships with every build (web and desktop).
      name: 'shardstorm-font-licence',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'licenses/fonts-OFL.txt',
          source: readFileSync(new URL('./src/assets/fonts/OFL.txt', import.meta.url), 'utf8'),
        });
      },
    },
    {
      // What a phone needs to keep the game on its home screen and to start it without a connection.
      // build-single.mjs and the desktop shell do without.
      name: 'shardstorm-home-screen',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'icon', type: 'image/png', href: './icons/icon-192.png' }, injectTo: 'head' },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: './icons/touch-180.png' }, injectTo: 'head' },
      ],
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          // index.html is in the bundle by now, so that its text counts for the version too.
          const files = Object.values(bundle).filter((f) => !f.fileName.startsWith('licenses/'));
          const hash = createHash('sha256');
          for (const f of [...files].sort((a, b) => (a.fileName < b.fileName ? -1 : 1))) hash.update(f.fileName).update(f.type === 'chunk' ? f.code : f.source);
          const list = JSON.stringify([...files.map((f) => `./${f.fileName}`), './manifest.webmanifest', './icons/icon-192.png']);
          const sw = readFileSync(web('sw.js'), 'utf8');
          this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw.replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12))).replace("['__FILES__']", list) });
          this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: readFileSync(web('manifest.webmanifest'), 'utf8') });
          for (const icon of readdirSync(web('icons/'))) this.emitFile({ type: 'asset', fileName: `icons/${icon}`, source: readFileSync(web(`icons/${icon}`)) });
        },
      },
    },
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Several tests run minutes of simulated play (golden master, bot runs): ~2-3 s each on a
    // fast machine, and shared CI runners can be 2-3x slower than that.
    testTimeout: 30_000,
  },
});
