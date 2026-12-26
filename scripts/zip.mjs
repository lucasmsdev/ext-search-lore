import { zipSync } from 'fflate';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const sourceDir = 'dist';
const outFile = 'axiom-lore-finder.zip';

async function listFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => (entry.isDirectory() ? listFiles(join(dir, entry.name)) : [join(dir, entry.name)])),
  );
  return nested.flat();
}

const files = {};
for (const file of await listFiles(sourceDir)) {
  // Zip entries always use "/", also on Windows.
  files[relative(sourceDir, file).split(sep).join('/')] = await readFile(file);
}

await writeFile(outFile, zipSync(files, { level: 9 }));
console.log(`Pronto: ${outFile} (${Object.keys(files).length} arquivos). Envie esse arquivo.`);
