import * as esbuild from 'esbuild';
import { cpSync, mkdirSync } from 'fs';

async function build() {
  const isWatch = process.argv.includes('--watch');

  const commonOptions: esbuild.BuildOptions = {
    bundle: true,
    target: 'chrome120',
    format: 'iife',
    sourcemap: isWatch ? 'inline' : false,
    minify: !isWatch,
  };

  const entries = [
    { entryPoints: ['src/background/index.ts'], outfile: 'dist/background.js' },
    { entryPoints: ['src/content/index.ts'], outfile: 'dist/content.js' },
    { entryPoints: ['src/popup/index.ts'], outfile: 'dist/popup.js' },
    { entryPoints: ['src/options/index.ts'], outfile: 'dist/options.js' },
  ];

  mkdirSync('dist', { recursive: true });

  if (isWatch) {
    for (const entry of entries) {
      const ctx = await esbuild.context({ ...commonOptions, ...entry });
      await ctx.watch();
    }
    console.log('Watching for changes...');
  } else {
    await Promise.all(entries.map(entry => esbuild.build({ ...commonOptions, ...entry })));
    console.log('Build complete!');
  }

  cpSync('src/manifest.json', 'dist/manifest.json');
  cpSync('src/popup/index.html', 'dist/popup.html');
  cpSync('src/popup/styles.css', 'dist/popup.css');
  cpSync('src/options/index.html', 'dist/options.html');
  cpSync('src/options/styles.css', 'dist/options.css');
}

build().catch(console.error);
