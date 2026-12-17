import { build, context } from 'esbuild';
import { cp, mkdir, rm } from 'node:fs/promises';

const watch = process.argv.includes('--watch');
const outdir = 'dist';

const staticFiles = [
  ['src/manifest.json', 'manifest.json'],
  ['src/options/options.html', 'options.html'],
  ['src/options/options.css', 'options.css'],
];

const common = {
  bundle: true,
  target: 'chrome116',
  platform: 'browser',
  logLevel: 'info',
  legalComments: 'none',
};

const entries = [
  { entryPoints: ['src/background/index.js'], outfile: `${outdir}/background.js`, format: 'esm' },
  { entryPoints: ['src/content/index.js'], outfile: `${outdir}/content.js`, format: 'iife' },
  { entryPoints: ['src/options/options.js'], outfile: `${outdir}/options.js`, format: 'iife' },
];

async function copyStatic() {
  await Promise.all(staticFiles.map(([from, to]) => cp(from, `${outdir}/${to}`)));
}

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await copyStatic();

if (watch) {
  for (const entry of entries) {
    const ctx = await context({ ...common, ...entry, sourcemap: 'inline' });
    await ctx.watch();
  }
  console.log('Watching for changes (static files are copied only at start)...');
} else {
  await Promise.all(entries.map((entry) => build({ ...common, ...entry, minify: true })));
  console.log(`Build ready in ./${outdir}: load it in chrome://extensions (Load unpacked).`);
}
