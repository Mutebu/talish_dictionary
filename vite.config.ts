import { createHash } from 'node:crypto';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Writes the list of built files into dist/sw.js, so the whole app and dictionary are stored for offline use. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const dir = join(import.meta.dirname, 'dist');
    const files = globSync('**/*.*', { cwd: dir }).map((f) => f.replaceAll('\\', '/')).filter((f) => f !== 'sw.js' && !/(greek|vietnamese|devanagari|math|extra|vazirmatn-latin-ext).*\.woff2$/.test(f)).sort();
    const hash = createHash('sha256');
    for (const f of files) hash.update(f).update(readFileSync(join(dir, f)));
    const core = files.filter((f) => !/^data\/w\d+\.json$/.test(f)), words = files.filter((f) => !core.includes(f));
    const sw = readFileSync(join(dir, 'sw.js'), 'utf8').replace('__VERSION__', hash.digest('hex').slice(0, 12))
      .replace('[/*CORE*/]', JSON.stringify(['./', ...core.filter((f) => f !== 'index.html')])).replace('[/*WORDS*/]', JSON.stringify(words));
    writeFileSync(join(dir, 'sw.js'), sw);
  },
});

export default defineConfig({ base: './', plugins: [offline()], worker: { format: 'es' }, build: { target: 'es2022', assetsInlineLimit: 0 } });
