// Non-blank, non-comment lines, after Prettier. Test probes are not counted.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spikeDir } from './common.mjs';

async function count(file) {
  const text = await readFile(join(spikeDir, 'src/store', file), 'utf8');
  return text
    .replace(/\/\/ probe-start[\s\S]*?\/\/ probe-end/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => line.trim() && !line.trim().startsWith('//')).length;
}
async function group(outsideReact, insideReact) {
  const files = {};
  for (const file of [...outsideReact, ...insideReact])
    files[file] = await count(file);
  const sum = (list) => list.reduce((total, file) => total + files[file], 0);
  return {
    files,
    outsideReactLines: sum(outsideReact),
    totalLines: sum(Object.keys(files)),
  };
}
const result = {
  shared: await group(['core.ts'], []),
  reducer: await group(['reducerStore.ts'], ['ReducerRoot.tsx']),
  external: await group(['externalStore.ts'], ['useExternalState.ts']),
};
await writeFile(
  join(spikeDir, 'results/lines.json'),
  JSON.stringify(result, null, 1) + '\n',
);
console.log(JSON.stringify(result));
