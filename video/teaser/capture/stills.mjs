// Renders checking stills of the teaser at the given frames, from one bundle: node capture/stills.mjs scale f1 f2 …
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import path from 'node:path';
const [scale, ...frames] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..');
const serveUrl = await bundle({ entryPoint: path.join(root, 'src/index.ts'), publicDir: path.join(root, 'public') });
const composition = await selectComposition({ serveUrl, id: 'Teaser' });
for (const f of frames) {
  await renderStill({ serveUrl, composition, frame: Number(f), scale: Number(scale), output: path.join(root, `out/s-${f}.png`), imageFormat: 'png' });
  console.log('still', f);
}
