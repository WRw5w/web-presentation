import { copyFile, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';

const source = new URL('../dist/web_presentation_white_figures/', import.meta.url);
const target = new URL('../web_presentation_white_figures/', import.meta.url);
const sourceAssets = new URL('_astro/', source);
const targetAssets = new URL('_astro/', target);
const sourceFiles = await readdir(sourceAssets, { withFileTypes: true });

if (!sourceFiles.length || sourceFiles.some(entry => !entry.isFile())) {
  throw new Error('Expected a nonempty directory of Astro asset files.');
}

await mkdir(targetAssets, { recursive: true });
for (const { name } of sourceFiles) {
  const encodedName = encodeURIComponent(name);
  await copyFile(new URL(encodedName, sourceAssets), new URL(encodedName, targetAssets));
}

const index = await readFile(new URL('index.html', source), 'utf8');
await writeFile(new URL('index.html', target), index.replace(/^[\t ]+$/gm, ''), 'utf8');
await copyFile(new URL('../dist/.nojekyll', import.meta.url), new URL('../.nojekyll', import.meta.url));

const preservedLegacyAssets = new Set(['index.Qv6h_3Sy.css']);
const currentNames = new Set([...sourceFiles.map(({ name }) => name), ...preservedLegacyAssets]);
const previousFiles = await readdir(targetAssets, { withFileTypes: true });
for (const entry of previousFiles) {
  if (entry.isFile() && !currentNames.has(entry.name)) {
    await unlink(new URL(encodeURIComponent(entry.name), targetAssets));
  }
}

console.log(`Prepared the GitHub Pages entry and ${sourceFiles.length} Astro assets.`);
