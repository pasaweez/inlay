// The import table of docs/ARCHITECTURE.md. A script, because in oxlint it needs one long override for each folder.
import { globSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const SOURCE = join(import.meta.dirname, '../src');
const MAY_IMPORT: Record<string, string[]> = {
  domain: [],
  geometry: ['domain'],
  drawing: ['domain', 'geometry'],
  export: ['domain', 'geometry', 'drawing'],
  storage: ['domain'],
  photos: ['domain'],
  templates: ['domain', 'storage'],
  editor: [
    'domain',
    'geometry',
    'drawing',
    'export',
    'storage',
    'photos',
    'templates',
  ],
  ui: ['domain', 'geometry', 'drawing', 'export', 'editor'],
  testing: [
    'domain',
    'geometry',
    'drawing',
    'export',
    'storage',
    'photos',
    'templates',
    'editor',
  ],
  'main.tsx': ['ui', 'editor', 'testing', 'styles.css'],
};
const REACT_PACKAGES = /^(react|react-dom|radix-ui|lucide-react)(\/|$)/;

const problems: string[] = [];
for (const file of globSync('**/*.{ts,tsx}', { cwd: SOURCE })) {
  const folder = file.split('/')[0];
  const canUseReact =
    folder === 'ui' || file === 'main.tsx' || file === 'editor/useEditor.ts';
  const source = readFileSync(join(SOURCE, file), 'utf8');
  // Matches `from 'x'`, `import 'x'`, and `import('x')`.
  for (const [, specifier] of source.matchAll(
    /(?:\bfrom|\bimport)\s*\(?\s*'([^']+)'/g,
  )) {
    if (REACT_PACKAGES.test(specifier) && !canUseReact)
      problems.push(`${file}: React is not allowed here (${specifier})`);
    if (!specifier.startsWith('.')) continue;
    const target = relative(SOURCE, join(SOURCE, dirname(file), specifier));
    // Outside src/ only tests look, at the old app.
    if (target.startsWith('..')) continue;
    const targetFolder = target.split('/')[0];
    if (targetFolder !== folder && !MAY_IMPORT[folder]?.includes(targetFolder))
      problems.push(`${file}: may not import ${targetFolder} (${specifier})`);
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
