import { build } from 'esbuild';
await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2021',
  outfile: 'dist/cyberdeck.js',
  loader: { '.json': 'json' },
  legalComments: 'none',
});
