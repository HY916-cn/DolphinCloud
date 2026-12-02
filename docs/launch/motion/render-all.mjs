// 把全部合成渲染到 out/：默认 1080p（out/<id>.mp4），加 --4k 渲染 4K（out/<id>-4k.mp4）。
import {execFileSync} from 'node:child_process';

const fourK = process.argv.includes('--4k');
const ids = execFileSync('npx', ['remotion', 'compositions', '--quiet'], {encoding: 'utf8'})
  .split(/\s+/)
  .filter((id) => id && (fourK ? id.endsWith('4K') : !id.endsWith('4K')));

for (const id of ids) {
  const file = fourK ? `out/${id.replace(/4K$/, '')}-4k.mp4` : `out/${id}.mp4`;
  console.log(`\n▶ ${id} → ${file}`);
  execFileSync('npx', ['remotion', 'render', id, file], {stdio: 'inherit'});
}
